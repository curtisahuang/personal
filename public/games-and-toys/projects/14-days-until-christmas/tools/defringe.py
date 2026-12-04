"""Remove white matte contamination from cut-out portraits.

For each edge pixel, estimate the true foreground color F from nearby solid pixels inside the
figure, model the observed color as a mix of F and white, and take the white back out.
The outermost pixels get F outright, and semi-transparent pixels that were mostly white
lose opacity so they read as background instead of glow.

Before that, small pure-white or near-white blobs that poke out of the silhouette between strands
(leftover chunks of the original white background) are made transparent.

Needs Pillow, numpy and scipy:  python3 -m pip install pillow numpy scipy
Usage (from the game folder):   python3 tools/defringe.py images/char /tmp/clean ryu_a ryu_b
Check the results over a dark background before copying them back over the originals.
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

BAND = 7          # px from transparency treated as the edge band
CORE_ERODE = 3    # px eroded from the opaque area to get "clean" interior colors
OUTER = 1.6       # px: the outermost rim takes the interior color outright


def remove_islands(img, max_area=2600):
    """Make leftover background chunks transparent: small near-white, colorless blobs that touch the
    outside and sit against darker hair. Big or light-surrounded whites (shirts, highlights inside
    the figure) are kept."""
    rgb, a = img[..., :3], img[..., 3] / 255.0
    lum = rgb.mean(-1)
    sat = rgb.max(-1) - rgb.min(-1)
    transparent = a < 0.03
    white = (lum > 205) & (sat < 32) & ~transparent
    labels, n = ndi.label(white)
    removed = np.zeros(white.shape, bool)
    for i, sl in enumerate(ndi.find_objects(labels), start=1):
        if sl is None:
            continue
        pad = tuple(slice(max(0, s.start - 3), s.stop + 3) for s in sl)
        comp = labels[pad] == i
        area = comp.sum()
        if area > max_area:
            continue
        ring = ndi.binary_dilation(comp, iterations=2) & ~comp
        if not ring.any():
            continue
        tr = transparent[pad][ring]
        pure = lum[pad][comp].mean() > 236 and sat[pad][comp].mean() < 16
        if pure and tr.mean() >= 0.1 and area <= max_area * 2.5:
            removed[pad] |= comp                  # pure white poking out: the old background, whatever is next to it
            continue
        if tr.mean() < 0.2:                       # must stick out into the background
            continue
        solid_ring = ~tr
        if solid_ring.any() and lum[pad][ring][solid_ring].mean() > 165:
            continue                              # surrounded by light pixels: shirt/highlight, keep
        removed[pad] |= comp
    if removed.any():
        soft = ndi.binary_dilation(removed, iterations=1)
        lumw = np.clip((lum - 170) / 60, 0, 1)    # whiter -> more transparent (feathers the blob edge)
        a2 = np.where(removed, 0.0, np.where(soft, a * (1 - lumw), a))
        img = img.copy()
        img[..., 3] = a2 * 255.0
    return img, int(removed.sum())


def defringe(rgba):
    img, islands = remove_islands(rgba.astype(np.float32))
    defringe.islands = islands
    rgb, a = img[..., :3], img[..., 3] / 255.0

    transparent = a < 0.03
    dist_out = ndi.distance_transform_edt(~transparent)          # distance to the nearest transparent pixel
    lum = rgb.mean(-1)
    sat = rgb.max(-1) - rgb.min(-1)
    # interior reference colors: solid pixels, minus near-white ones (leftover background would spread white back out)
    core = ndi.binary_erosion(a > 0.98, iterations=CORE_ERODE) & ~((lum > 215) & (sat < 26))
    band = (~transparent) & (dist_out <= BAND)

    # Interior color, smoothed a little, propagated outward to every pixel from its nearest core pixel
    w = ndi.gaussian_filter(core.astype(np.float32), 1.5)
    smooth = np.stack([ndi.gaussian_filter(rgb[..., c] * core, 1.5) for c in range(3)], -1) / np.maximum(w, 1e-4)[..., None]
    _, (iy, ix) = ndi.distance_transform_edt(~core, return_indices=True)
    F = smooth[iy, ix]

    # How much white is mixed in: project (O - F) onto (W - F)
    W = 255.0
    d = W - F
    t = ((rgb - F) * d).sum(-1) / np.maximum((d * d).sum(-1), 1.0)
    t = np.clip(t, 0.0, 1.0)
    t[~band] = 0.0
    t[t < 0.06] = 0.0     # leave dark linework alone

    out_rgb = rgb - t[..., None] * d                              # remove the white component
    outer = band & (dist_out <= OUTER)
    out_rgb[outer] = F[outer]                                     # outermost rim: pure interior color

    # Opacity: white-ish semi-transparent pixels were mostly background
    semi = np.clip((1.0 - a) / 0.5, 0.0, 1.0)                     # 0 for opaque, 1 for half-transparent or less
    a_new = a * (1.0 - t * (0.35 + 0.65 * semi))
    # a gentle 1px choke on the outer rim keeps the silhouette crisp
    a_new = np.where(outer, a_new * 0.85, a_new)

    out = np.dstack([np.clip(out_rgb, 0, 255), np.clip(a_new * 255.0, 0, 255)])
    out[transparent] = 0
    return out.round().astype(np.uint8), t


if __name__ == "__main__":
    src, dst, *names = sys.argv[1:]
    for n in names:
        im = np.asarray(Image.open(f"{src}/{n}.png").convert("RGBA"))
        out, t = defringe(im)
        Image.fromarray(out, "RGBA").save(f"{dst}/{n}.png", optimize=True)
        print(f"{n}: islands removed {defringe.islands} px, touched {int((t > 0).sum())} edge px, mean white removed {float(t[t > 0].mean() if (t > 0).any() else 0):.2f}")

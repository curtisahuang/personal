# basic-pitch (vendored)

[Spotify basic-pitch](https://github.com/spotify/basic-pitch-ts) `@spotify/basic-pitch@1.0.1`
(Apache-2.0, see `LICENSE`), bundled with TensorFlow.js 3.21 (also Apache-2.0) (core + converter +
WebGL/CPU backends only) into one script so the game stays build-free.
Loaded lazily by `assets/js/transcribe.js` the first time a chart is generated.

- `basic-pitch.bundle.js` sets `window.BasicPitchLib = { BasicPitch, outputToNotesPoly, noteFramesToTime, tf }`
- `model/` is the model shipped in the npm package

## Rebuilding

```sh
npm install --ignore-scripts @spotify/basic-pitch@1.0.1 esbuild
```

`entry.js`:

```js
import * as tf from '@tensorflow/tfjs';
import { BasicPitch, outputToNotesPoly, noteFramesToTime } from '@spotify/basic-pitch';
window.BasicPitchLib = { BasicPitch, outputToNotesPoly, noteFramesToTime, tf };
```

`tf-shim.js` (drops tfjs-layers/tfjs-data, which basic-pitch doesn't use):

```js
export * from '@tensorflow/tfjs-core';
export * from '@tensorflow/tfjs-converter';
import '@tensorflow/tfjs-core/dist/public/chained_ops/register_all_chained_ops'; // tensor.slice() etc.
import '@tensorflow/tfjs-backend-webgl';
import '@tensorflow/tfjs-backend-cpu';
```

```sh
npx esbuild entry.js --bundle --minify --format=iife --platform=browser --target=es2019 \
  --alias:@tensorflow/tfjs=./tf-shim.js --define:process.env.NODE_ENV='"production"' \
  --main-fields=module,main --legal-comments=none --outfile=basic-pitch.bundle.js
```

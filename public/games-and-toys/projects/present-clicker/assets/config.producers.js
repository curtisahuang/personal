// Present Clicker configuration: producers.
// Split out from main game logic for easier editing.
//
// Optional text overrides:
//   dread: { description, flavor }  shown once the workshop starts to feel "off"
//   twist: { name, description, flavor }  shown after the summoning

window.PRESENT_CLICKER_PRODUCERS = [
  {
    id: "assistant_elf",
    name: "Assistant Elf",
    description: "An anxious elf who clicks for you once per second.",
    flavor: "HR insists they are \"volunteers\".",
    dread: { flavor: "HR insists they are \"volunteers\". HR has started wearing robes." },
    twist: {
      name: "Assistant Imp-Elf",
      description: "Same anxious elf, now with tiny horns and a dental plan.",
      flavor: "First paid lunch break in 300 years. Some of them cried."
    },
    type: "assistant",
    baseCost: 15,
    costMultiplier: 1.15,
    basePps: 1,
    unlockAtPresents: 0
  },
  {
    id: "small_workshop",
    name: "Small Workshop",
    description: "A cozy workshop with questionable fire exits.",
    flavor: "Smells like cocoa and industrial solvent.",
    dread: { flavor: "Smells like cocoa, industrial solvent, and faintly of sulfur." },
    twist: {
      name: "Small Furnace Workshop",
      description: "A cozy workshop. The fire exits now lead to more fire.",
      flavor: "Finally, central heating."
    },
    type: "factory",
    baseCost: 100,
    costMultiplier: 1.15,
    basePps: 5,
    unlockAtPresents: 50
  },
  {
    id: "assembly_line",
    name: "Automated Assembly Line",
    description: "Robots lovingly tighten bow #2,471,334.",
    flavor: "The safety manual is just the word \"Don't\".",
    twist: {
      description: "Robots lovingly tighten bow #2,471,334 with red-hot pliers.",
      flavor: "The safety manual is now just the word \"Do\"."
    },
    type: "factory",
    baseCost: 1000,
    costMultiplier: 1.17,
    basePps: 25,
    unlockAtPresents: 400
  },
  {
    id: "offshore_sweatshop",
    name: "Offshore Sweatshop",
    description: "The clouds outside are mostly exhaust.",
    flavor: "Santa calls it \"remote working\".",
    dread: { flavor: "Santa calls it \"remote working\". Satna calls it \"phase one\"." },
    twist: {
      name: "Offshore Sweatlodge",
      description: "The clouds outside are mostly brimstone. An improvement, air-quality wise.",
      flavor: "Satan calls it \"a sweatshop\", because he doesn't do euphemisms."
    },
    type: "factory",
    baseCost: 15000,
    costMultiplier: 1.18,
    basePps: 150,
    unlockAtPresents: 5000
  },
  {
    id: "interdimensional_warehouse",
    name: "Interdimensional Fulfillment Center",
    description: "Packages ship before they are ordered.",
    flavor: "Time zones are more of a suggestion.",
    dread: { flavor: "Time zones are more of a suggestion. One of the dimensions is very warm." },
    twist: {
      description: "Packages ship before they are ordered, via the Downstairs Annex.",
      flavor: "Time zones are more of a suggestion. Eternity is a shift length."
    },
    type: "factory",
    baseCost: 250000,
    costMultiplier: 1.2,
    basePps: 1500,
    unlockAtPresents: 100000
  },
  {
    id: "ritual_circle",
    name: "Ritual Circle",
    description: "The break room summoning circle, now a permanent fixture.",
    flavor: "Produces gifts and an uneasy humming noise.",
    type: "ritual",
    baseCost: 5000000,
    costMultiplier: 1.25,
    basePps: 20000,
    unlockAtPps: 1000000,
    requiresFlag: "satanSummoned"
  },
  {
    id: "abandoned_mall_ritual",
    name: "Abandoned Mall Summoning",
    description: "The food court chants in perfect harmony.",
    flavor: "Ho ho ho becomes something else entirely.",
    type: "ritual",
    baseCost: 15000000000,
    costMultiplier: 1.28,
    basePps: 30000000,
    unlockAtPps: 40000000,
    requiresFlag: "satanSummoned"
  },
  {
    id: "infernal_reindeer_ranch",
    name: "Infernal Reindeer Ranch",
    description: "Flaming-hoofed reindeer haul presents through molten chimneys.",
    flavor: "The hooves jingle and clatter. The smoke smells like cinnamon and brimstone.",
    type: "ritual",
    baseCost: 400000000000,
    costMultiplier: 1.3,
    basePps: 400000000,
    unlockAtPps: 1000000000,
    requiresFlag: "satanSummoned"
  },
  {
    id: "krampus_call_center",
    name: "Krampus Call Center",
    description: "Every unanswered complaint fuels another cursed gift shipment.",
    flavor: "Hold music alternates between carols and distant, echoing chains.",
    type: "ritual",
    baseCost: 40000000000000,
    costMultiplier: 1.32,
    basePps: 15000000000,
    unlockAtPps: 100000000000,
    requiresFlag: "satanSummoned"
  },
  {
    id: "hellmouth_distribution_node",
    name: "Hellmouth Distribution Node",
    description: "A rift in the floor spits out perfectly wrapped packages and sparks.",
    flavor: "You are advised not to look directly into the loading bay.",
    type: "ritual",
    baseCost: 2500000000000000,
    costMultiplier: 1.35,
    basePps: 400000000000,
    unlockAtPps: 6000000000000,
    requiresFlag: "satanSummoned"
  },
  {
    id: "santa_demon_council",
    name: "Council of Santas-Demonic",
    description: "Infinite red suits, infinite contracts, surprisingly fair worker rights.",
    flavor: "Their bells ring in perfect, oppressive unison. Meetings end on time.",
    type: "ritual",
    baseCost: 20000000000000000,
    costMultiplier: 1.38,
    basePps: 1500000000000,
    unlockAtPps: 50000000000000,
    requiresFlag: "satanSummoned"
  },
  {
    id: "naughty_list_datacenter",
    name: "Naughty List Data Center",
    description: "Every sin indexed, cross-referenced, and gift-wrapped to match.",
    flavor: "He sees you when you're sleeping. The servers see you the rest of the time.",
    type: "ritual",
    baseCost: 150000000000000000,
    costMultiplier: 1.4,
    basePps: 5000000000000,
    unlockAtPps: 400000000000000,
    requiresFlag: "satanSummoned"
  },
  {
    id: "coal_futures_exchange",
    name: "Coal Futures Exchange",
    description: "Traders short next year's naughty kids and go long on stockings.",
    flavor: "The ticker only has one symbol. It is always up.",
    type: "ritual",
    baseCost: 500000000000000000,
    costMultiplier: 1.42,
    basePps: 9000000000000,
    unlockAtPps: 1200000000000000,
    requiresFlag: "satanSummoned"
  },
  {
    id: "chimney_portal_network",
    name: "Chimney Portal Network",
    description: "Every chimney on Earth now opens onto the same very warm hearth.",
    flavor: "Last-mile delivery is now zero-mile delivery.",
    type: "ritual",
    baseCost: 1000000000000000000,
    costMultiplier: 1.44,
    basePps: 12000000000000,
    unlockAtPps: 2500000000000000,
    requiresFlag: "satanSummoned"
  },
  {
    id: "nine_circles_logistics",
    name: "Nine Circles Logistics Park",
    description: "Nine concentric warehouses, each one handling a worse stage of fulfillment.",
    flavor: "Circle Seven is returns. Nobody volunteers for Circle Seven.",
    type: "ritual",
    baseCost: 1500000000000000000,
    costMultiplier: 1.46,
    basePps: 15000000000000,
    unlockAtPps: 4000000000000000,
    requiresFlag: "satanSummoned"
  },
  {
    id: "elves_local_666",
    name: "Elves' Union Local 666",
    description: "The elves finally unionize. Productivity hits an all-time high.",
    flavor: "Collective bargaining, now with a literal collective. Santa was not invited.",
    type: "ritual",
    baseCost: 2500000000000000000,
    costMultiplier: 1.5,
    basePps: 20000000000000,
    unlockAtPps: 6000000000000000,
    requiresFlag: "satanSummoned"
  }
];

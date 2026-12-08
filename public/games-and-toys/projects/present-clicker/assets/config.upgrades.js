// Present Clicker configuration: upgrades.
// Split out from main game logic for easier editing.
//
// unlock: { totalPresents, pps, flag, upgrade }  (all optional, all must hold)
// effect: one effect object, or an array of them.
// Optional text overrides:
//   dread: { name, description }  shown once the workshop starts to feel "off"
//   twist: { name, description }  shown after the summoning
// The shop lists upgrades sorted by cost, so order here is just for humans.

window.PRESENT_CLICKER_UPGRADES = [
  // --- Clicking -----------------------------------------------------------
  {
    id: "better_gloves",
    name: "Padded Mittens",
    description: "Clicking hurts less. Presents per click x2.",
    cost: 50,
    effect: { type: "ppcMultiplier", value: 2 },
    unlock: { totalPresents: 20 }
  },
  {
    id: "carpal_tunnel",
    name: "Questionable Ergonomics",
    description: "You lean in. Way in. +1 present per click.",
    cost: 250,
    effect: { type: "ppcAdd", value: 1 },
    unlock: { totalPresents: 150 }
  },
  {
    id: "industrial_gloves",
    name: "Industrial-Strength Gloves",
    description: "Your fingers are basically tiny forklifts now. +3 per click.",
    cost: 2500,
    effect: { type: "ppcAdd", value: 3 },
    unlock: { totalPresents: 1500 }
  },
  {
    id: "elf_adrenaline",
    name: "Elf Adrenaline Shots",
    description: "You stop blinking for a bit. Presents per click x3.",
    dread: { description: "You stop blinking. Your shadow keeps blinking for you. Presents per click x3." },
    cost: 15000,
    effect: { type: "ppcMultiplier", value: 3 },
    unlock: { totalPresents: 10000 }
  },
  {
    id: "phantom_clicks",
    name: "Phantom Clicks",
    description: "You swear you're still clicking even when you're not. +10 per click.",
    dread: { description: "Something is clicking when you're not. It is very good at it. +10 per click." },
    cost: 90000,
    effect: { type: "ppcAdd", value: 10 },
    unlock: { totalPresents: 60000 }
  },
  {
    id: "click_fingerprint_removal",
    name: "Fingerprint Removal Service",
    description: "No paper trail, no pointer trail. +25 per click.",
    cost: 750000,
    effect: { type: "ppcAdd", value: 25 },
    unlock: { totalPresents: 300000 }
  },
  {
    id: "quantum_pointer",
    name: "Quantum Pointer Device",
    description: "Each click happens in several timelines. Presents per click x4.",
    dread: { description: "Each click happens in several timelines. In one of them, it's warmer. Presents per click x4." },
    cost: 750000,
    effect: { type: "ppcMultiplier", value: 4 },
    unlock: { totalPresents: 400000 }
  },
  {
    id: "saint_nick_knuckles",
    name: "Saint Nick's Knuckles",
    description: "Your hand is now a festive blunt instrument. +50 per click.",
    twist: { name: "Old Nick's Knuckles", description: "Different Nick. Same knuckles. +50 per click." },
    cost: 3500000,
    effect: { type: "ppcAdd", value: 50 },
    unlock: { totalPresents: 2000000 }
  },
  {
    id: "chromatic_reindeer_energy",
    name: "Reindeer Energy Drink",
    description: "Illegally caffeinated. Presents per click x5.",
    twist: { description: "Now legally caffeinated, in Hell. Presents per click x5." },
    cost: 25000000,
    effect: { type: "ppcMultiplier", value: 5 },
    unlock: { totalPresents: 15000000 }
  },
  // Clicks that scale with production: each adds a share of presents/sec to every click.
  {
    id: "click_skim",
    name: "Clicker's Skim",
    description: "Every click quietly skims off the production line. Clicks also earn 1% of your presents/sec.",
    cost: 20000,
    effect: { type: "ppcPpsShare", value: 0.01 },
    unlock: { totalPresents: 10000 }
  },
  {
    id: "click_bonus_scheme",
    name: "Per-Click Bonus Scheme",
    description: "HR ties your bonus to click volume. Your bonus is more clicking. Clicks earn another 1% of presents/sec.",
    dread: { name: "Per-Clik Bonus Sceme" },
    cost: 2000000,
    effect: { type: "ppcPpsShare", value: 0.01 },
    unlock: { totalPresents: 1000000 }
  },
  {
    id: "click_hellforged_mouse",
    name: "Hellforged Mouse",
    description: "Forged in brimstone, double-clicks in two dimensions at once. Clicks earn another 1% of presents/sec.",
    cost: 5000000000,
    effect: { type: "ppcPpsShare", value: 0.01 },
    unlock: { flag: "satanSummoned", pps: 20000000 }
  },
  {
    id: "click_pitchfork",
    name: "Ergonomic Pitchfork",
    description: "Three prongs, three times the clicking surface. Clicks earn another 1% of presents/sec.",
    cost: 50000000000000,
    effect: { type: "ppcPpsShare", value: 0.01 },
    unlock: { flag: "satanSummoned", pps: 50000000000 }
  },
  {
    id: "click_rsi_settlement",
    name: "Repetitive Strain Settlement",
    description: "A class action pays out per click, retroactive to 1823. Clicks earn another 1% of presents/sec.",
    cost: 500000000000000000,
    effect: { type: "ppcPpsShare", value: 0.01 },
    unlock: { flag: "satanSummoned", pps: 50000000000000 }
  },

  // --- Assistants ---------------------------------------------------------
  {
    id: "assistant_whip",
    name: "Motivational Lanyards",
    description: "Each lanyard reads 'I'm Here For The Kids'. Assistants x2.",
    cost: 200,
    effect: { type: "typeMultiplier", targetType: "assistant", value: 2 },
    unlock: { totalPresents: 100 }
  },
  {
    id: "assistant_espresso_machine",
    name: "Elf Espresso Machine",
    description: "Assistant Elves discover triple-shot lattes. Assistants x2.",
    cost: 1200,
    effect: { type: "typeMultiplier", targetType: "assistant", value: 2 },
    unlock: { totalPresents: 800 }
  },
  {
    id: "assistant_clone_program",
    name: "Assistant Cloning Program",
    description: "It's not overtime if there are more of them. Assistant Elves x3.",
    dread: { description: "It's not overtime if there are more of them. One clone came back wrong. Assistant Elves x3." },
    cost: 60000,
    effect: { type: "producerMultiplier", targetId: "assistant_elf", value: 3 },
    unlock: { totalPresents: 40000 }
  },
  {
    id: "elf_therapy_pamphlet",
    name: "Elf Therapy Pamphlet (Unread)",
    description: "Acknowledging burnout counts as a wellness initiative. Assistants x1.5.",
    twist: { name: "Actual Therapist (Demon, Licensed)", description: "Turns out he's a great listener. Assistants x1.5." },
    cost: 900000000,
    effect: { type: "typeMultiplier", targetType: "assistant", value: 1.5 },
    unlock: { pps: 12000000 }
  },

  // --- Factories ----------------------------------------------------------
  {
    id: "overtime",
    name: "Mandatory Overtime",
    description: "Factories run hotter. Factory output x2.",
    twist: { name: "Overtime (Paid, Time-and-a-Half)", description: "Satan was horrified it wasn't already. Factory output x2." },
    cost: 5000,
    effect: { type: "typeMultiplier", targetType: "factory", value: 2 },
    unlock: { totalPresents: 2000 }
  },
  {
    id: "workshop_bunkbeds",
    name: "Workshop Bunk Beds",
    description: "Nobody ever has to leave. Small Workshop output x2.",
    dread: { description: "Nobody ever has to leave. Nobody ever can. Small Workshop output x2." },
    cost: 35000,
    effect: { type: "producerMultiplier", targetId: "small_workshop", value: 2 },
    unlock: { totalPresents: 25000 }
  },
  {
    id: "assembly_overclock",
    name: "Overclocked Assembly Lines",
    description: "The lines start ignoring safety warnings. Assembly Line output x2.",
    cost: 150000,
    effect: { type: "producerMultiplier", targetId: "assembly_line", value: 2 },
    unlock: { totalPresents: 90000 }
  },
  {
    id: "sweatshop_global_sourcing",
    name: "Global Sourcing Anomaly",
    description: "Offshore Sweatshops find suppliers in places that shouldn't exist. Output x2.",
    dread: { description: "Offshore Sweatshops find suppliers in places that shouldn't exist. Prices quoted in souls. Output x2." },
    cost: 900000,
    effect: { type: "producerMultiplier", targetId: "offshore_sweatshop", value: 2 },
    unlock: { totalPresents: 550000 }
  },
  {
    id: "warehouse_non_euclidean_layout",
    name: "Non-Euclidean Shelving",
    description: "The Fulfillment Center folds space. Fulfillment Center output x3.",
    cost: 7500000,
    effect: { type: "producerMultiplier", targetId: "interdimensional_warehouse", value: 3 },
    unlock: { totalPresents: 4000000 }
  },
  {
    id: "ghost_shift",
    name: "Unscheduled Ghost Shift",
    description: "A third shift clocks in under 'Other'. Factory output x1.75.",
    dread: { description: "A third shift clocks in under 'Other'. Their timecards are warm. Factory output x1.75." },
    cost: 8000000,
    effect: { type: "typeMultiplier", targetType: "factory", value: 1.75 },
    unlock: { totalPresents: 4000000 }
  },
  {
    id: "inventory_singularity",
    name: "Inventory Singularity Closet",
    description: "One closet, all stock. Factory output x1.5.",
    cost: 600000000,
    effect: { type: "typeMultiplier", targetType: "factory", value: 1.5 },
    unlock: { pps: 8000000 }
  },

  // --- Global -------------------------------------------------------------
  {
    id: "time_dilation",
    name: "North Pole Time Dilation",
    description: "Hours stretch. Global output x2.",
    dread: { description: "Hours stretch. Something in the stretch is breathing. Global output x2." },
    cost: 100000,
    effect: { type: "globalMultiplier", value: 2 },
    unlock: { totalPresents: 50000 }
  },
  {
    id: "skip_proofreading",
    name: "Cut the Proofreading Budget",
    description: "Copy editors are a cost center. Memos ship faster. Global output x1.25.",
    dread: { description: "Copy editors are a cost center. Letters are basically interchangeable. Global output x1.25." },
    cost: 250000,
    effect: [
      { type: "globalMultiplier", value: 1.25 },
      { type: "setFlag", flag: "proofreadingCut", value: true }
    ],
    unlock: { totalPresents: 150000 }
  },
  {
    id: "shift_splitter",
    name: "Shift Splitter Algorithm",
    description: "You and your schedule are both in two places at once. Global output x1.5.",
    cost: 2500000,
    effect: { type: "globalMultiplier", value: 1.5 },
    unlock: { totalPresents: 1500000 }
  },
  {
    id: "holiday_spin",
    name: "Holiday Spin Department",
    description: "Rebrands 'crunch' as 'tradition'. Global output x1.5.",
    twist: { name: "Honesty Department", description: "Rebrands 'tradition' back to 'crunch', then bans it. Global output x1.5." },
    cost: 150000000,
    effect: { type: "globalMultiplier", value: 1.5 },
    unlock: { pps: 1500000 }
  },

  // --- The summoning ------------------------------------------------------
  {
    id: "summon_santa",
    name: "Summon Santa (Morale Visit)",
    description: "Management has approved one (1) in-person visit from S-A-N-T-A to boost morale. Ritual instructions typed by the intern. Unchecked.",
    dread: {
      name: "Summon Satan (Morale Visit)",
      description: "Management has approved one (1) in-perso visit from S-A-T-A-N to boost moral. Ritual instrucitons typed by the intern. Unchecked. Unchekced."
    },
    cost: 40000000,
    effect: { type: "setFlag", flag: "satanSummoned", value: true },
    unlock: { pps: 1000000, upgrade: "skip_proofreading" }
  },

  // --- Under new management (post-summoning) ------------------------------
  {
    id: "hell_dental",
    name: "Dental Plan (Actually Good)",
    description: "Satan read the old benefits package and needed to sit down. Assistants x3.",
    cost: 60000000,
    effect: { type: "typeMultiplier", targetType: "assistant", value: 3 },
    unlock: { flag: "satanSummoned" }
  },
  {
    id: "brimstone_heating",
    name: "Brimstone Central Heating",
    description: "First warm winter in workshop history. Nobody can feel their fingers, in a good way. Factory output x3.",
    cost: 120000000,
    effect: { type: "typeMultiplier", targetType: "factory", value: 3 },
    unlock: { flag: "satanSummoned" }
  },
  {
    id: "compliance_wreaths",
    name: "Compliance Wreaths",
    description: "Festive signage reminds everyone the circle is load-bearing. Ritual output x1.5.",
    cost: 35000000,
    effect: { type: "typeMultiplier", targetType: "ritual", value: 1.5 },
    unlock: { flag: "satanSummoned", pps: 250000 }
  },
  {
    id: "ritual_blood_signed_contracts",
    name: "Blood-Signed Contracts",
    description: "Ritual Circles bind a little tighter. Hell's contracts are long, but weirdly fair. Ritual output x2.",
    cost: 40000000,
    effect: { type: "typeMultiplier", targetType: "ritual", value: 2 },
    unlock: { flag: "satanSummoned", pps: 500000 }
  },
  {
    id: "union_recognized",
    name: "Union Recognized (By Hell)",
    description: "Satan calls collective bargaining \"adorable, and also binding.\" Presents per click x6.",
    cost: 250000000,
    effect: { type: "ppcMultiplier", value: 6 },
    unlock: { flag: "satanSummoned", pps: 3000000 }
  },
  {
    id: "four_day_week",
    name: "Four-Day Work Week",
    description: "Each day is now 42 hours long. Nobody can tell if this is better. Global output x2.",
    cost: 1500000000,
    effect: { type: "globalMultiplier", value: 2 },
    unlock: { flag: "satanSummoned", pps: 10000000 }
  },
  {
    id: "mall_food_court_entity",
    name: "Food Court Entity",
    description: "The Mall's food court wakes up hungry for quotas. Mall Summoning output x2.",
    cost: 80000000000,
    effect: { type: "producerMultiplier", targetId: "abandoned_mall_ritual", value: 2 },
    unlock: { flag: "satanSummoned", pps: 120000000 }
  },
  {
    id: "infernal_reindeer_anomaly",
    name: "Reindeer Flight Anomaly",
    description: "The Ranch tears shortcuts through impossible chimneys. Reindeer Ranch output x3.",
    cost: 2000000000000,
    effect: { type: "producerMultiplier", targetId: "infernal_reindeer_ranch", value: 3 },
    unlock: { flag: "satanSummoned", pps: 3000000000 }
  },
  {
    id: "krampus_call_center_anomaly",
    name: "Complaint Echo Anomaly",
    description: "Every unresolved ticket echoes twice as loud. Krampus Call Center output x3.",
    cost: 200000000000000,
    effect: { type: "producerMultiplier", targetId: "krampus_call_center", value: 3 },
    unlock: { flag: "satanSummoned", pps: 300000000000 }
  },
  {
    id: "hellmouth_distribution_anomaly",
    name: "Hellmouth Throughput Anomaly",
    description: "The Distribution Node yawns wider. Hellmouth output x3.",
    cost: 12000000000000000,
    effect: { type: "producerMultiplier", targetId: "hellmouth_distribution_node", value: 3 },
    unlock: { flag: "satanSummoned", pps: 20000000000000 }
  },
  {
    id: "santa_council_anomaly",
    name: "Council Convergence Anomaly",
    description: "The Council of Santas overlaps across realities. Council output x3.",
    cost: 100000000000000000,
    effect: { type: "producerMultiplier", targetId: "santa_demon_council", value: 3 },
    unlock: { flag: "satanSummoned", pps: 150000000000000 }
  },
  {
    id: "datacenter_omniscience_patch",
    name: "Omniscience Patch",
    description: "The Data Center now indexes intentions, not just actions. Naughty List Data Center output x3.",
    cost: 800000000000000000,
    effect: { type: "producerMultiplier", targetId: "naughty_list_datacenter", value: 3 },
    unlock: { flag: "satanSummoned", pps: 1200000000000000 }
  },
  {
    id: "coal_exchange_short_squeeze",
    name: "Coal Short Squeeze",
    description: "A suspiciously well-behaved generation sends coal prices to the moon. Coal Futures Exchange output x3.",
    cost: 2500000000000000000,
    effect: { type: "producerMultiplier", targetId: "coal_futures_exchange", value: 3 },
    unlock: { flag: "satanSummoned", pps: 4000000000000000 }
  },
  {
    id: "chimney_flue_merger",
    name: "Great Flue Merger",
    description: "All chimneys consolidate into one very long chimney. Chimney Portal Network output x3.",
    cost: 8000000000000000000,
    effect: { type: "producerMultiplier", targetId: "chimney_portal_network", value: 3 },
    unlock: { flag: "satanSummoned", pps: 12000000000000000 }
  },
  {
    id: "nine_circles_tenth_circle",
    name: "A Tenth Circle (Overflow)",
    description: "Peak season demands an extra circle. Nobody asks what goes in it. Nine Circles output x3.",
    cost: 15000000000000000000,
    effect: { type: "producerMultiplier", targetId: "nine_circles_logistics", value: 3 },
    unlock: { flag: "satanSummoned", pps: 25000000000000000 }
  },
  {
    id: "union_collective_agreement",
    name: "Collective Agreement (Ratified)",
    description: "Paid eternity leave, a four-day week, and a clause banning the word 'jolly'. All production x2.",
    cost: 25000000000000000000,
    effect: { type: "globalMultiplier", value: 2 },
    unlock: { flag: "satanSummoned", pps: 40000000000000000 }
  }
];

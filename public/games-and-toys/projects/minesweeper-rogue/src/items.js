(() => {
// How each effect combines across items (and across copies of the same item).
const EFFECT_RULES = {
  bombPenaltyDelta: "add",
  bombPenaltyMultiplier: "multiply",
  levelCompleteTimeBonus: "add",
  timeTickMultiplier: "multiply",
  shopPriceMultiplier: "multiply",
  goldMultiplier: "multiply",
  lowTimeGoldBonus: "add",
  overclockGoldBonus: "add",
  chainRevealGoldBonus: "add",
  bigChainGoldBonus: "add",
  unusedFlagGoldBonus: "add",
  noFlagClearGoldBonus: "add",
  bombDetonationGoldBonus: "add",
  firstDetonationGoldBonus: "add",
  shopInterestRate: "add",
  shopInterestCap: "add",
  bombDetonationEndsRun: "or",
  firstDetonationShield: "or",
  firstClickCrossReveal: "or",
  rerollAfterPurchase: "or",
};

const BASE_RUN_EFFECTS = Object.fromEntries(Object.entries(EFFECT_RULES).map(([key, rule]) => [
  key,
  rule === "multiply" ? 1 : rule === "or" ? false : 0,
]));

const SHOP_RARITY_WEIGHTS = {
  common: 60,
  rare: 30,
  epic: 10,
  legendary: 8,
};
const LEGENDARY_SHOP_INTERVAL = 3;

const SHOP_ITEM_DEFINITIONS = [
  {
    id: "blast-suit",
    name: "Blast Suit",
    description: "Prevents one bomb detonation penalty.",
    rarity: "common",
    cost: 10,
    purchase(context) {
      context.addPassiveItem({
        id: "blast-suit",
        name: "Blast Suit",
        description: "Prevents one bomb detonation penalty.",
        rarity: "common",
        charges: 1,
        maxCharges: 1,
        preventsBombPenalty: true,
      });
      context.setMessage("Bought Blast Suit. The next bomb penalty will be prevented.");
    },
  },
  {
    id: "watch-small",
    name: "Watch (sm)",
    description: "Adds 50 seconds to the run timer.",
    rarity: "common",
    cost: 15,
    purchase(context) {
      context.adjustTime(50, "Bought Watch (sm). Added 50 seconds.");
    },
  },
  {
    id: "bomb-shield",
    name: "Bomb Shield",
    description: "Decreases bomb damage by 50%.",
    rarity: "rare",
    cost: 30,
    unique: true,
    purchase(context) {
      context.addPassiveItem({
        id: "bomb-shield",
        name: "Bomb Shield",
        description: "Decreases bomb damage by 50%.",
        rarity: "rare",
        effects: {
          bombPenaltyMultiplier: 0.5,
        },
      });
      context.setMessage("Bought Bomb Shield. Bomb penalties are reduced by 50%.");
    },
  },
  {
    id: "alarm-clock",
    name: "Alarm Clock",
    description: "Adds 120 seconds to the run timer.",
    rarity: "rare",
    cost: 25,
    purchase(context) {
      context.adjustTime(120, "Bought Alarm Clock. Added 120 seconds.");
    },
  },
  {
    id: "grandfathers-clock",
    name: "Grandfather's Clock",
    description: "Adds 250 seconds to the run timer.",
    rarity: "epic",
    cost: 40,
    purchase(context) {
      context.adjustTime(250, "Bought Grandfather's Clock. Added 250 seconds.");
    },
  },
  {
    id: "spy-master",
    name: "Spy Master",
    description: "Automatically marks 3 bombs bordering your first opening on the next level.",
    rarity: "rare",
    cost: 15,
    purchase(context) {
      context.addPassiveItem({
        id: "spy-master",
        name: "Spy Master",
        description: "Automatically marks bombs bordering a level's first opening.",
        rarity: "rare",
        pendingAutoFlags: 3,
      });
      context.setMessage("Bought Spy Master. It will mark 3 bombs after the next level starts.");
    },
  },
  {
    id: "time-dilation",
    name: "Time Dilation",
    description: "Time decreases at a rate of 0.9 seconds per second.",
    rarity: "rare",
    cost: 30,
    purchase(context) {
      context.addPassiveItem({
        id: "time-dilation",
        name: "Time Dilation",
        description: "Time decreases at a rate of 0.9 seconds per second.",
        rarity: "rare",
        effects: {
          timeTickMultiplier: 0.9,
        },
      });
      context.setMessage("Bought Time Dilation. Time now drains more slowly.");
    },
  },
  {
    id: "scouter",
    name: "Scouter",
    description: "One use. Finds the spot that will open the largest reveal on this level.",
    rarity: "common",
    cost: 8,
    purchase(context) {
      context.addActiveItem({
        id: "scouter",
        name: "Scouter",
        description: "Finds the spot that will open the largest reveal on this level.",
        rarity: "common",
        charges: 1,
        maxCharges: 1,
        use(activeContext) {
          return activeContext.highlightLargestReveal();
        },
      });
      context.setMessage("Bought Scouter. Use it during a level to find the biggest reveal.");
    },
  },
  {
    id: "bomb-marker",
    name: "Bomb Marker",
    description: "One use. Marks all bombs in a selected 3 × 3 area.",
    rarity: "common",
    cost: 10,
    purchase(context) {
      context.addActiveItem({
        id: "bomb-marker",
        name: "Bomb Marker",
        description: "Marks all bombs in a selected 3 × 3 area.",
        rarity: "common",
        charges: 1,
        maxCharges: 1,
        target: "tile",
        activationMessage: "Bomb Marker armed. Select a tile to mark bombs in its 3 × 3 area.",
        use(activeContext, tileIndex) {
          return activeContext.markBombsInArea(tileIndex);
        },
      });
      context.setMessage("Bought Bomb Marker. Use it during a level, then select a tile.");
    },
  },
  {
    id: "restocker",
    name: "Restocker",
    description: "Rerolls a random remaining shop item after each purchase.",
    rarity: "epic",
    cost: 50,
    unique: true,
    purchase(context) {
      context.addPassiveItem({
        id: "restocker",
        name: "Restocker",
        description: "Rerolls a random remaining shop item after each purchase.",
        rarity: "epic",
        effects: {
          rerollAfterPurchase: true,
        },
      });
      context.setMessage("Bought Restocker. The shop will reroll a remaining item after each purchase.");
    },
  },
  {
    id: "discount-card",
    name: "Discount Card",
    description: "Reduces all shop item prices by 50%.",
    rarity: "epic",
    cost: 50,
    unique: true,
    purchase(context) {
      context.addPassiveItem({
        id: "discount-card",
        name: "Discount Card",
        description: "Shop item prices are reduced by 50%.",
        rarity: "epic",
        effects: {
          shopPriceMultiplier: 0.5,
        },
      });
      context.setMessage("Bought Discount Card. Shop item prices are reduced by 50%.");
    },
  },
  {
    id: "yolo",
    name: "YOLO",
    description: "Doubles gold received, but timer runs at 1.5 speed.",
    rarity: "epic",
    cost: 30,
    purchase(context) {
      context.addPassiveItem({
        id: "yolo",
        name: "YOLO",
        description: "Doubles gold received, but timer runs at 1.5 speed.",
        rarity: "epic",
        effects: {
          goldMultiplier: 2,
          timeTickMultiplier: 1.5,
        },
      });
      context.setMessage("Bought YOLO. Gold is doubled, but time drains faster.");
    },
  },
  {
    id: "t-bomb",
    name: "T-bomb",
    description: "On each level's first click, marks bombs and opens safe tiles across that row and column. Each opening pays gold.",
    rarity: "epic",
    cost: 50,
    unique: true,
    purchase(context) {
      context.addPassiveItem({
        id: "t-bomb",
        name: "T-bomb",
        description: "First click reveals the clicked row and column, marking bombs and opening safe tiles.",
        rarity: "epic",
        effects: {
          firstClickCrossReveal: true,
        },
      });
      context.setMessage("Bought T-bomb. First clicks now blast open a row and column.");
    },
  },
  {
    id: "kiko-time-tithe",
    name: "Time Tithe",
    description: "3 uses per level. Sacrifice 15 seconds for 200 gold.",
    rarity: "epic",
    cost: 100,
    unique: true,
    purchase(context) {
      context.addActiveItem({
        id: "kiko-time-tithe",
        name: "Time Tithe",
        description: "3 uses per level. Sacrifice 15 seconds for 200 gold.",
        rarity: "epic",
        charges: 3,
        maxCharges: 3,
        rechargeEachLevel: true,
        use(activeContext) {
          return activeContext.sacrificeTimeForGold(15, 2);
        },
      });
      context.setMessage("Bought Time Tithe. Trade 15 seconds for 200 gold, up to 3 times per level.");
    },
  },
  {
    id: "zen",
    name: "Zen",
    description: "Timer stops, no gold drops, timer is set to 1, and any detonation ends the run. Grants a Scouter use every level.",
    rarity: "epic",
    cost: 100,
    unique: true,
    purchase(context) {
      context.addPassiveItem({
        id: "zen",
        name: "Zen",
        description: "Timer stops, no gold drops, and any bomb detonation ends the run.",
        rarity: "epic",
        effects: {
          goldMultiplier: 0,
          timeTickMultiplier: 0,
          bombDetonationEndsRun: true,
        },
      });
      context.addActiveItem({
        id: "zen-sight",
        name: "Zen Sight",
        description: "Once per level. Finds the spot that will open the largest reveal on this level.",
        rarity: "epic",
        charges: 1,
        maxCharges: 1,
        rechargeEachLevel: true,
        use(activeContext) {
          return activeContext.highlightLargestReveal();
        },
      });
      context.setTime(1, "Bought Zen. The timer is frozen at 1, but any detonation ends the run. Zen Sight finds a safe reveal each level.");
    },
  },
  {
    id: "hourglass",
    name: "Hourglass",
    description: "Gain 15 seconds every time you clear a level.",
    rarity: "rare",
    cost: 30,
    purchase(context) {
      context.addPassiveItem({
        id: "hourglass",
        name: "Hourglass",
        description: "Gain 15 seconds every time you clear a level.",
        rarity: "rare",
        effects: {
          levelCompleteTimeBonus: 15,
        },
      });
      context.setMessage("Bought Hourglass. Each level clear adds 15 seconds.");
    },
  },
  {
    id: "piggy-bank",
    name: "Piggy Bank",
    description: "When you leave the shop, earn 20% interest on unspent gold (max 2000).",
    rarity: "common",
    cost: 10,
    purchase(context) {
      context.addPassiveItem({
        id: "piggy-bank",
        name: "Piggy Bank",
        description: "When you leave the shop, earn 20% interest on unspent gold (max 2000).",
        rarity: "common",
        effects: {
          shopInterestRate: 0.2,
          shopInterestCap: 20,
        },
      });
      context.setMessage("Bought Piggy Bank. Unspent gold earns interest when you leave the shop.");
    },
  },
  {
    id: "pawn-shop",
    name: "Pawn Shop",
    description: "Sell one passive item in a shop for half its price.",
    rarity: "rare",
    cost: 0,
    purchase(context) {
      context.addPassiveItem({
        id: "pawn-shop",
        name: "Pawn Shop",
        description: "Sell one passive item in a shop for half its price. Use the Sell button on an item card.",
        rarity: "rare",
        charges: 1,
        maxCharges: 1,
        sellCharges: true,
      });
      context.setMessage("Bought Pawn Shop. Sell a passive item from your item list while in a shop.");
    },
  },
  {
    id: "fuse-cutter",
    name: "Fuse Cutter",
    description: "Bomb penalties are 10 seconds shorter.",
    rarity: "rare",
    cost: 25,
    purchase(context) {
      context.addPassiveItem({
        id: "fuse-cutter",
        name: "Fuse Cutter",
        description: "Bomb penalties are 10 seconds shorter.",
        rarity: "rare",
        effects: {
          bombPenaltyDelta: -10,
        },
      });
      context.setMessage("Bought Fuse Cutter. Bomb penalties are 10 seconds shorter.");
    },
  },
  {
    id: "coin-flip",
    name: "Coin Flip",
    description: "One use. Pick a hidden tile. Heads: it's handled safely (opened, or flagged if a bomb). Tails: it's opened normally.",
    rarity: "common",
    cost: 6,
    purchase(context) {
      context.addActiveItem({
        id: "coin-flip",
        name: "Coin Flip",
        description: "Pick a hidden tile. Heads: it's handled safely (opened, or flagged if a bomb). Tails: it's opened normally.",
        rarity: "common",
        charges: 1,
        maxCharges: 1,
        target: "tile",
        activationMessage: "Coin Flip ready. Select a hidden tile to flip for.",
        use(activeContext, tileIndex) {
          return activeContext.coinFlipTile(tileIndex);
        },
      });
      context.setMessage("Bought Coin Flip. Use it during a level, then select a hidden tile.");
    },
  },
  {
    id: "seismograph",
    name: "Seismograph",
    description: "Once per level. Shows the exact number of bombs in a selected 5 × 5 area.",
    rarity: "rare",
    cost: 20,
    purchase(context) {
      context.addActiveItem({
        id: "seismograph",
        name: "Seismograph",
        description: "Once per level. Shows the exact number of bombs in a selected 5 × 5 area.",
        rarity: "rare",
        charges: 1,
        maxCharges: 1,
        rechargeEachLevel: true,
        target: "tile",
        activationMessage: "Seismograph armed. Select the center of a 5 × 5 area.",
        use(activeContext, tileIndex) {
          return activeContext.measureBombsInArea(tileIndex, 2);
        },
      });
      context.setMessage("Bought Seismograph. Once per level, count the bombs in a 5 × 5 area.");
    },
  },
  {
    id: "domino",
    name: "Domino",
    description: "Chain Opens that open 4 or more tiles pay an extra 300 gold.",
    rarity: "legendary",
    cost: 45,
    unique: true,
    purchase(context) {
      context.addPassiveItem({
        id: "domino",
        name: "Domino",
        description: "Chain Opens that open 4 or more tiles pay an extra 300 gold.",
        rarity: "legendary",
        effects: {
          bigChainGoldBonus: 3,
        },
      });
      context.setMessage("Bought Domino. Big Chain Opens pay extra gold.");
    },
  },
  {
    id: "mind-palace",
    name: "Mind Palace",
    description: "Clear a level without placing a flag to earn 50 gold per bomb.",
    rarity: "legendary",
    cost: 45,
    unique: true,
    purchase(context) {
      context.addPassiveItem({
        id: "mind-palace",
        name: "Mind Palace",
        description: "Clear a level without placing a flag to earn 50 gold per bomb.",
        rarity: "legendary",
        effects: {
          noFlagClearGoldBonus: 0.5,
        },
      });
      context.setMessage("Bought Mind Palace. Clear levels without flags for a bonus.");
    },
  },
  {
    id: "lightning-rod",
    name: "Lightning Rod",
    description: "The first bomb you detonate each level has no penalty and pays 500 gold.",
    rarity: "legendary",
    cost: 45,
    unique: true,
    purchase(context) {
      context.addPassiveItem({
        id: "lightning-rod",
        name: "Lightning Rod",
        description: "The first bomb you detonate each level has no penalty and pays 500 gold.",
        rarity: "legendary",
        effects: {
          firstDetonationShield: true,
          firstDetonationGoldBonus: 5,
        },
      });
      context.setMessage("Bought Lightning Rod. Your first detonation each level is grounded.");
    },
  },
  {
    id: "overclock",
    name: "Overclock",
    description: "Timer drains 1.2× faster, but reveals pay an extra 100 gold below 90 seconds.",
    rarity: "legendary",
    cost: 45,
    unique: true,
    purchase(context) {
      context.addPassiveItem({
        id: "overclock",
        name: "Overclock",
        description: "Timer drains 1.2× faster, but reveals pay an extra 100 gold below 90 seconds.",
        rarity: "legendary",
        effects: {
          timeTickMultiplier: 1.2,
          overclockGoldBonus: 1,
        },
      });
      context.setMessage("Bought Overclock. Time drains faster, but low-time reveals pay more.");
    },
  },
];

function createEmptyRunItems() {
  return {
    activeItems: [],
    passiveItems: [],
  };
}

function createShopInventory(count, ownedUniqueItemIds = [], level = 0) {
  const isAvailable = (item) => !ownedUniqueItemIds.includes(item.id);
  const guaranteedItems = [];
  const watch = SHOP_ITEM_DEFINITIONS.find((item) => item.id === "watch-small");

  if (count > 0 && watch) {
    guaranteedItems.push(watch);
  }

  // Every few levels, one slot is a legendary to give the run a build direction.
  if (count > guaranteedItems.length && level > 0 && level % LEGENDARY_SHOP_INTERVAL === 0) {
    const legendary = createRandomShopItem((item) => item.rarity === "legendary" && isAvailable(item));

    if (legendary) {
      guaranteedItems.push(legendary);
    }
  }

  const items = [
    ...guaranteedItems,
    ...createRandomShopItems(
      count - guaranteedItems.length,
      (item) => !guaranteedItems.includes(item) && isAvailable(item),
    ),
  ];

  return items.map(createShopOffer);
}

function createRandomShopOffer(index, excludedItemIds = [], ownedUniqueItemIds = []) {
  const item =
    createRandomShopItem((candidate) => !excludedItemIds.includes(candidate.id) && !ownedUniqueItemIds.includes(candidate.id))
    || createRandomShopItem((candidate) => !ownedUniqueItemIds.includes(candidate.id))
    || createRandomShopItem();

  return createShopOffer(item, index);
}

function hasNewShopOffer(excludedItemIds = [], ownedUniqueItemIds = []) {
  return SHOP_ITEM_DEFINITIONS.some((item) => (
    !excludedItemIds.includes(item.id) && !ownedUniqueItemIds.includes(item.id)
  ));
}

function getOwnedUniqueItemIds(ownedItemIds) {
  return SHOP_ITEM_DEFINITIONS
    .filter((item) => item.unique && ownedItemIds.includes(item.id))
    .map((item) => item.id);
}

function createRandomShopItem(filter = () => true) {
  return pickWeightedShopItem(SHOP_ITEM_DEFINITIONS.filter(filter));
}

function createRandomShopItems(count, filter = () => true) {
  const availableItems = SHOP_ITEM_DEFINITIONS.filter(filter);
  const selectedItems = [];

  while (selectedItems.length < count && availableItems.length > 0) {
    const selectedItem = pickWeightedShopItem(availableItems);

    selectedItems.push(selectedItem);
    availableItems.splice(availableItems.indexOf(selectedItem), 1);
  }

  return selectedItems;
}

function pickWeightedShopItem(items) {
  if (items.length === 0) {
    return null;
  }

  const totalWeight = items.reduce((total, item) => total + getShopRarityWeight(item), 0);

  if (totalWeight <= 0) {
    return shuffle(items)[0];
  }

  let roll = Math.random() * totalWeight;

  for (const item of items) {
    roll -= getShopRarityWeight(item);

    if (roll <= 0) {
      return item;
    }
  }

  return items[items.length - 1];
}

function getShopRarityWeight(item) {
  return SHOP_RARITY_WEIGHTS[item.rarity || "common"] ?? SHOP_RARITY_WEIGHTS.common;
}

function createShopOffer(item, index) {
  return {
    ...item,
    shopOfferId: `${item.id}-${index}`,
    sold: false,
  };
}

function purchaseShopItem(item, context) {
  item.purchase(context);
}

function getShopItemDefinitions() {
  return SHOP_ITEM_DEFINITIONS;
}

function combineEffects(effects, sourceEffects = {}) {
  const combined = { ...effects };

  for (const [key, rule] of Object.entries(EFFECT_RULES)) {
    if (sourceEffects[key] === undefined) {
      continue;
    }

    if (rule === "multiply") {
      combined[key] = (combined[key] ?? 1) * sourceEffects[key];
    } else if (rule === "or") {
      combined[key] = Boolean(combined[key] || sourceEffects[key]);
    } else {
      combined[key] = (combined[key] ?? 0) + sourceEffects[key];
    }
  }

  return combined;
}

function getRunEffects(passiveItems, temporaryModifiers) {
  return [...passiveItems, ...temporaryModifiers].reduce(
    (effects, source) => combineEffects(effects, source.effects || source),
    BASE_RUN_EFFECTS,
  );
}

function consumeTemporaryModifiers(temporaryModifiers, trigger) {
  for (const modifier of temporaryModifiers) {
    if (modifier.trigger === trigger) {
      modifier.remainingUses -= 1;
    }
  }

  return temporaryModifiers.filter((modifier) => modifier.remainingUses > 0);
}

function shuffle(values) {
  const result = [...values];

  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }

  return result;
}

window.MinesweeperItems = {
  combineEffects,
  consumeTemporaryModifiers,
  createEmptyRunItems,
  createShopInventory,
  createRandomShopOffer,
  getOwnedUniqueItemIds,
  getShopItemDefinitions,
  hasNewShopOffer,
  getRunEffects,
  purchaseShopItem,
};
})();

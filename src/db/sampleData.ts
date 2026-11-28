import type { Rarity } from "@/constants/databaseTypes";
import type { AppDatabase } from "@/db/DatabaseProvider";
import { DEFAULT_CONTAINER_NAME } from "@/db/repositories/containers";
import {
  clearEnsuredTagsCache,
  seedDefaultTagsInTransaction,
  setItemTagsInTransaction,
} from "@/db/repositories/tags";
import {
  charactersTable,
  itemsTable,
  ledgerTable,
  storageLocationsTable,
  tagsTable,
} from "@/db/schema";
import type { CoinDenomination } from "@/utils/currency";
import { eq } from "drizzle-orm";

const SAMPLE_CHARACTER_NAME = "Sample Character";
const SAMPLE_POUCH_NAME = "Pouch";
const SAMPLE_BAG_NAME = "Bag of Holding";
const SAMPLE_CHEST_NAME = "Camp Chest";

type SampleContainerKey = "equipped" | "pouch" | "bag" | "chest";

type SampleItem = {
  name: string;
  description?: string;
  weight: number;
  quantity: number;
  rarity?: Rarity;
  value?: number;
  value_currency?: CoinDenomination;
  container: SampleContainerKey;
  tags: readonly string[];
  deletedDaysAgo?: number;
};

const CONTAINER_NAME_BY_KEY: Record<SampleContainerKey, string> = {
  equipped: DEFAULT_CONTAINER_NAME,
  pouch: SAMPLE_POUCH_NAME,
  bag: SAMPLE_BAG_NAME,
  chest: SAMPLE_CHEST_NAME,
};

// Placeholder weights & values, not rules data: enough for column layout,
// encumbrance math, tags, rarity dots, and quick-use testing.
const SAMPLE_ITEMS: SampleItem[] = [
  // Equipped (6)
  {
    name: "Breastplate",
    weight: 20,
    quantity: 1,
    value: 400,
    value_currency: "gp",
    container: "equipped",
    tags: ["Armor"],
  },
  {
    name: "Greatsword",
    weight: 6,
    quantity: 1,
    value: 50,
    value_currency: "gp",
    container: "equipped",
    tags: ["Weapon"],
  },
  {
    name: "Longbow",
    weight: 2,
    quantity: 1,
    value: 50,
    value_currency: "gp",
    container: "equipped",
    tags: ["Weapon"],
  },
  {
    name: "Arrows",
    weight: 0.05,
    quantity: 20,
    value: 1,
    value_currency: "gp",
    container: "equipped",
    tags: ["Ammunition"],
  },
  {
    name: "Cloak of Protection",
    weight: 1,
    quantity: 1,
    rarity: "Uncommon",
    value: 500,
    value_currency: "gp",
    container: "equipped",
    tags: ["Armor", "Magic"],
  },
  {
    name: "Signet Ring",
    weight: 0,
    quantity: 1,
    value: 5,
    value_currency: "gp",
    container: "equipped",
    tags: ["Misc"],
  },

  // Pouch (6)
  {
    name: "Potion of Cure Light Wounds",
    weight: 0.5,
    quantity: 3,
    rarity: "Uncommon",
    value: 50,
    value_currency: "gp",
    container: "pouch",
    tags: ["Potion", "Magic"],
  },
  {
    name: "Scroll of Flaming Hands",
    weight: 0.1,
    quantity: 2,
    rarity: "Uncommon",
    value: 75,
    value_currency: "gp",
    container: "pouch",
    tags: ["Scroll", "Magic"],
  },
  {
    name: "Antitoxin Vial",
    weight: 0.2,
    quantity: 2,
    value: 50,
    value_currency: "gp",
    container: "pouch",
    tags: ["Potion"],
  },
  {
    name: "Thieves' Tools",
    weight: 1,
    quantity: 1,
    value: 25,
    value_currency: "gp",
    container: "pouch",
    tags: ["Tool"],
  },
  {
    name: "Tinderbox",
    weight: 1,
    quantity: 1,
    value: 5,
    value_currency: "sp",
    container: "pouch",
    tags: ["Tool"],
  },
  {
    name: "Chalk",
    weight: 0,
    quantity: 5,
    value: 1,
    value_currency: "cp",
    container: "pouch",
    tags: ["Misc"],
  },

  // Bag of Holding (8)
  {
    name: "Rations (1 day)",
    weight: 2,
    quantity: 7,
    value: 5,
    value_currency: "sp",
    container: "bag",
    tags: ["Food & Drink"],
  },
  {
    name: "Waterskin",
    weight: 5,
    quantity: 2,
    value: 2,
    value_currency: "sp",
    container: "bag",
    tags: ["Food & Drink"],
  },
  {
    name: "Rope of Climbing",
    weight: 3,
    quantity: 1,
    rarity: "Uncommon",
    value: 200,
    value_currency: "gp",
    container: "bag",
    tags: ["Magic", "Tool"],
  },
  {
    name: "Torch",
    weight: 1,
    quantity: 8,
    value: 1,
    value_currency: "cp",
    container: "bag",
    tags: ["Consumable", "Tool"],
  },
  {
    name: "Potion of Greater Healing",
    weight: 0.5,
    quantity: 2,
    rarity: "Rare",
    value: 150,
    value_currency: "gp",
    container: "bag",
    tags: ["Potion", "Magic"],
  },
  {
    name: "Scroll of Feather Fall",
    weight: 0.1,
    quantity: 1,
    rarity: "Uncommon",
    value: 60,
    value_currency: "gp",
    container: "bag",
    tags: ["Scroll", "Magic"],
  },
  {
    name: "Ruby Gemstone",
    weight: 0.1,
    quantity: 3,
    rarity: "Rare",
    value: 250,
    value_currency: "gp",
    container: "bag",
    tags: ["Treasure"],
  },
  {
    name: "Crowbar",
    weight: 5,
    quantity: 1,
    value: 2,
    value_currency: "gp",
    container: "bag",
    tags: ["Tool"],
  },

  // Camp Chest (7 — stowed)
  {
    name: "Two-Person Tent",
    weight: 20,
    quantity: 1,
    value: 2,
    value_currency: "gp",
    container: "chest",
    tags: ["Misc"],
  },
  {
    name: "Bedroll",
    weight: 7,
    quantity: 1,
    value: 1,
    value_currency: "gp",
    container: "chest",
    tags: ["Misc"],
  },
  {
    name: "Chain Mail (Spare)",
    weight: 55,
    quantity: 1,
    value: 75,
    value_currency: "gp",
    container: "chest",
    tags: ["Armor"],
  },
  {
    name: "Silver Trade Bar",
    weight: 1,
    quantity: 4,
    value: 5,
    value_currency: "gp",
    container: "chest",
    tags: ["Treasure"],
  },
  {
    name: "Sun Blade Hilt",
    weight: 1,
    quantity: 1,
    rarity: "Very Rare",
    container: "chest",
    tags: ["Weapon", "Magic"],
  },
  {
    name: "Silvered Arrows",
    weight: 0.05,
    quantity: 12,
    rarity: "Uncommon",
    value: 10,
    value_currency: "gp",
    container: "chest",
    tags: ["Ammunition"],
  },
  {
    name: "Worn Lantern",
    weight: 2,
    quantity: 1,
    rarity: "Common",
    value: 5,
    value_currency: "gp",
    container: "chest",
    tags: ["Misc"],
    deletedDaysAgo: 1,
  },
];

export type SampleDataResult = {
  id: number;
  name: string;
  status: "created" | "reloaded";
};

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

// Anchoring to local midnight keeps seeded entries inside their intended day
// groups (Today, Yesterday, ...) regardless of the clock time on reload.
// Format matches SQLite's CURRENT_TIMESTAMP (`YYYY-MM-DD HH:MM:SS`, UTC) so
// lexicographic ORDER BY timestamp sorts seeded and live rows together.
const timestampOffset = (
  nowMs: number,
  daysAgo: number,
  hoursAgo: number,
): string => {
  const dayStart = new Date(nowMs);
  dayStart.setHours(0, 0, 0, 0);
  dayStart.setDate(dayStart.getDate() - daysAgo);
  return new Date(Math.min(nowMs, dayStart.getTime() + hoursAgo * HOUR_MS))
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
};

/**
 * Ensures exactly one live sample character with its containers, items, and
 * ledger history. Reloading reuses the character row and replaces its contents,
 * so repeated runs do not pile up fixtures.
 */
export const loadSampleData = async (
  db: AppDatabase,
): Promise<SampleDataResult> =>
  db.transaction((tx) => {
    const nowMs = Date.now();
    const existing = tx
      .select()
      .from(charactersTable)
      .where(eq(charactersTable.name, SAMPLE_CHARACTER_NAME))
      .get();

    const characterId = (() => {
      if (existing === undefined) {
        const created = tx
          .insert(charactersTable)
          .values({
            name: SAMPLE_CHARACTER_NAME,
            copper: 15,
            silver: 40,
            gold: 125,
            platinum: 2,
          })
          .returning()
          .get();
        return created.character_id;
      }

      tx.delete(ledgerTable)
        .where(eq(ledgerTable.character_id, existing.character_id))
        .run();
      tx.update(itemsTable)
        .set({ deleted_at: new Date() })
        .where(eq(itemsTable.character_id, existing.character_id))
        .run();
      tx.update(storageLocationsTable)
        .set({ deleted_at: new Date() })
        .where(eq(storageLocationsTable.character_id, existing.character_id))
        .run();
      tx.update(tagsTable)
        .set({ deleted_at: new Date() })
        .where(eq(tagsTable.character_id, existing.character_id))
        .run();
      clearEnsuredTagsCache(existing.character_id);
      tx.update(charactersTable)
        .set({
          deleted_at: null,
          copper: 15,
          silver: 40,
          gold: 125,
          platinum: 2,
          max_encumbrance: 100,
          weight_tracking: true,
        })
        .where(eq(charactersTable.character_id, existing.character_id))
        .run();
      return existing.character_id;
    })();

    const insertedContainers = tx
      .insert(storageLocationsTable)
      .values([
        {
          character_id: characterId,
          name: DEFAULT_CONTAINER_NAME,
          description: null,
          weight: 0,
          is_fixed_weight: false,
          carrying: true,
          rarity: "Common",
          properties: null,
        },
        {
          character_id: characterId,
          name: SAMPLE_POUCH_NAME,
          description: null,
          weight: 1,
          is_fixed_weight: false,
          carrying: true,
          rarity: "Common",
          properties: null,
        },
        {
          character_id: characterId,
          name: SAMPLE_BAG_NAME,
          description: "Extradimensional space",
          weight: 15,
          is_fixed_weight: true,
          carrying: true,
          rarity: "Uncommon",
          properties: null,
        },
        {
          character_id: characterId,
          name: SAMPLE_CHEST_NAME,
          description: "Left at camp",
          weight: 25,
          is_fixed_weight: false,
          carrying: false,
          rarity: "Common",
          properties: null,
        },
      ])
      .returning()
      .all();

    const containerId = (name: string): number => {
      const found = insertedContainers.find(
        (container) => container.name === name,
      );
      if (found === undefined) {
        throw new Error(`Sample container insert failed: ${name}`);
      }
      return found.storage_location_id;
    };

    const tagIdByName = seedDefaultTagsInTransaction(tx, characterId);

    const itemIdByName = new Map<string, number>();
    const itemStorageIdByName = new Map<string, number>();

    for (const item of SAMPLE_ITEMS) {
      const createdItem = tx
        .insert(itemsTable)
        .values({
          character_id: characterId,
          storage_location_id: containerId(
            CONTAINER_NAME_BY_KEY[item.container],
          ),
          name: item.name,
          description: item.description ?? null,
          weight: item.weight,
          quantity: item.quantity,
          rarity: item.rarity ?? "Common",
          value: item.value ?? null,
          value_currency: item.value_currency ?? null,
          deleted_at:
            item.deletedDaysAgo === undefined
              ? null
              : new Date(nowMs - item.deletedDaysAgo * DAY_MS),
        })
        .returning()
        .get();

      itemIdByName.set(createdItem.name, createdItem.item_id);
      itemStorageIdByName.set(
        createdItem.name,
        createdItem.storage_location_id,
      );

      const tagIds = item.tags.flatMap((name) => {
        const id = tagIdByName.get(name);
        return id === undefined ? [] : [id];
      });
      if (tagIds.length > 0) {
        setItemTagsInTransaction(tx, createdItem.item_id, tagIds);
      }
    }

    const ledgerItemRef = (
      name: string,
    ): { item_id: number; storage_location_id: number } => {
      const itemId = itemIdByName.get(name);
      const storageId = itemStorageIdByName.get(name);
      if (itemId === undefined || storageId === undefined) {
        throw new Error(`Sample ledger item lookup failed: ${name}`);
      }
      return { item_id: itemId, storage_location_id: storageId };
    };

    // Inserted oldest to newest so ledger_id order matches chronological order.
    tx.insert(ledgerTable)
      .values([
        // Eighteen days ago — campaign kickoff.
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 18, 8.5),
          kind: "item",
          event_type: "item_acquired",
          ...ledgerItemRef("Greatsword"),
          quantity_delta: 1,
          message: "Added Greatsword",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 18, 9),
          kind: "item",
          event_type: "item_acquired",
          ...ledgerItemRef("Longbow"),
          quantity_delta: 1,
          message: "Added Longbow",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 18, 9.5),
          kind: "item",
          event_type: "item_bought",
          ...ledgerItemRef("Arrows"),
          quantity_delta: 20,
          copper_delta: -100,
          note: "Fletcher",
          message: "Bought Arrows x20 for 1 gp — Fletcher",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 18, 10),
          kind: "item",
          event_type: "item_bought",
          ...ledgerItemRef("Two-Person Tent"),
          quantity_delta: 1,
          copper_delta: -200,
          note: "Outfitter",
          message: "Bought Two-Person Tent x1 for 2 gp — Outfitter",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 18, 10.5),
          kind: "item",
          event_type: "item_bought",
          ...ledgerItemRef("Bedroll"),
          quantity_delta: 1,
          copper_delta: -100,
          note: "Outfitter",
          message: "Bought Bedroll x1 for 1 gp — Outfitter",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 18, 11),
          kind: "item",
          event_type: "item_bought",
          ...ledgerItemRef("Tinderbox"),
          quantity_delta: 1,
          copper_delta: -50,
          note: "General store",
          message: "Bought Tinderbox x1 for 5 sp — General store",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 18, 11.5),
          kind: "item",
          event_type: "item_bought",
          ...ledgerItemRef("Chalk"),
          quantity_delta: 5,
          copper_delta: -5,
          note: "General store",
          message: "Bought Chalk x5 for 5 cp — General store",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 18, 13),
          kind: "currency",
          event_type: "currency_spent",
          copper_delta: -40,
          note: "Roadside lunch",
          message: "Spent 4 sp — Roadside lunch",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 18, 19),
          kind: "currency",
          event_type: "currency_spent",
          copper_delta: -150,
          note: "Wayfarer Inn",
          message: "Spent 15 sp — Wayfarer Inn",
        },

        // Fifteen days ago — borderland patrol.
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 15, 8),
          kind: "item",
          event_type: "item_used",
          ...ledgerItemRef("Rations (1 day)"),
          quantity_delta: -1,
          message: "Used Rations (1 day)",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 15, 10),
          kind: "item",
          event_type: "item_used",
          ...ledgerItemRef("Arrows"),
          quantity_delta: -1,
          message: "Used Arrows",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 15, 10.5),
          kind: "item",
          event_type: "item_used",
          ...ledgerItemRef("Arrows"),
          quantity_delta: -1,
          message: "Used Arrows",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 15, 12),
          kind: "item",
          event_type: "item_acquired",
          ...ledgerItemRef("Thieves' Tools"),
          quantity_delta: 1,
          note: "Bandit camp chest",
          message: "Looted Thieves' Tools x1 — Bandit camp chest",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 15, 12.5),
          kind: "currency",
          event_type: "currency_received",
          copper_delta: 1850,
          note: "Bandit purse",
          message: "Received 18.5 gp — Bandit purse",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 15, 15),
          kind: "item",
          event_type: "item_used",
          ...ledgerItemRef("Waterskin"),
          quantity_delta: -1,
          message: "Used Waterskin",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 15, 18),
          kind: "currency",
          event_type: "currency_spent",
          copper_delta: -50,
          note: "Bridge toll",
          message: "Spent 5 sp — Bridge toll",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 15, 20),
          kind: "currency",
          event_type: "currency_spent",
          copper_delta: -80,
          note: "Ale and stew",
          message: "Spent 8 sp — Ale and stew",
        },

        // Twelve days ago — Old Mill ruins.
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 12, 9),
          kind: "item",
          event_type: "item_bought",
          ...ledgerItemRef("Crowbar"),
          quantity_delta: 1,
          copper_delta: -200,
          note: "Blacksmith",
          message: "Bought Crowbar x1 for 2 gp — Blacksmith",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 12, 11),
          kind: "item",
          event_type: "item_bought",
          ...ledgerItemRef("Antitoxin Vial"),
          quantity_delta: 2,
          copper_delta: -10000,
          note: "Herbalist",
          message: "Bought Antitoxin Vial x2 for 100 gp — Herbalist",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 12, 13.5),
          kind: "item",
          event_type: "item_used",
          ...ledgerItemRef("Torch"),
          quantity_delta: -1,
          message: "Used Torch",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 12, 15),
          kind: "item",
          event_type: "item_acquired",
          ...ledgerItemRef("Silver Trade Bar"),
          quantity_delta: 4,
          note: "Cellar lockbox",
          message: "Looted Silver Trade Bar x4 — Cellar lockbox",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 12, 16),
          kind: "item",
          event_type: "item_acquired",
          ...ledgerItemRef("Scroll of Flaming Hands"),
          quantity_delta: 2,
          note: "Wizard's desk",
          message: "Found Scroll of Flaming Hands x2 — Wizard's desk",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 12, 17.5),
          kind: "item",
          event_type: "item_used",
          ...ledgerItemRef("Potion of Cure Light Wounds"),
          quantity_delta: -1,
          message: "Used Potion of Cure Light Wounds",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 12, 19),
          kind: "currency",
          event_type: "currency_received",
          copper_delta: 4500,
          note: "Miller's reward",
          message: "Received 45 gp — Miller's reward",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 12, 20.5),
          kind: "currency",
          event_type: "currency_spent",
          copper_delta: -300,
          note: "Armor repairs",
          message: "Spent 3 gp — Armor repairs",
        },

        // Nine days ago — river crossing & bazaar.
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 9, 8.5),
          kind: "currency",
          event_type: "currency_spent",
          copper_delta: -100,
          note: "River ferry",
          message: "Spent 1 gp — River ferry",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 9, 10),
          kind: "item",
          event_type: "item_bought",
          ...ledgerItemRef("Silvered Arrows"),
          quantity_delta: 12,
          copper_delta: -12000,
          note: "Silversmith",
          message: "Bought Silvered Arrows x12 for 120 gp — Silversmith",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 9, 11.5),
          kind: "item",
          event_type: "item_acquired",
          ...ledgerItemRef("Chain Mail (Spare)"),
          quantity_delta: 1,
          note: "Mercenary salvage",
          message: "Looted Chain Mail (Spare) x1 — Mercenary salvage",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 9, 13),
          kind: "item",
          event_type: "item_acquired",
          ...ledgerItemRef("Scroll of Feather Fall"),
          quantity_delta: 1,
          note: "Tower study",
          message: "Found Scroll of Feather Fall x1 — Tower study",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 9, 14.5),
          kind: "currency",
          event_type: "currency_spent",
          copper_delta: -500,
          note: "Gatehouse bribe",
          message: "Spent 5 gp — Gatehouse bribe",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 9, 16),
          kind: "item",
          event_type: "item_acquired",
          ...ledgerItemRef("Sun Blade Hilt"),
          quantity_delta: 1,
          note: "Reliquary vault",
          message: "Found Sun Blade Hilt x1 — Reliquary vault",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 9, 17.5),
          kind: "item",
          event_type: "item_used",
          ...ledgerItemRef("Rations (1 day)"),
          quantity_delta: -1,
          message: "Used Rations (1 day)",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 9, 19),
          kind: "currency",
          event_type: "currency_received",
          copper_delta: 12000,
          note: "Guild commission",
          message: "Received 120 gp — Guild commission",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 9, 21),
          kind: "currency",
          event_type: "currency_spent",
          copper_delta: -250,
          note: "Inn room and bath",
          message: "Spent 2.5 gp — Inn room and bath",
        },

        // Six days ago — outfitting for the expedition.
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 6, 9),
          kind: "container",
          event_type: "container_created",
          storage_location_id: containerId(SAMPLE_BAG_NAME),
          message: "Created container Bag of Holding",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 6, 9.5),
          kind: "item",
          event_type: "item_bought",
          ...ledgerItemRef("Breastplate"),
          quantity_delta: 1,
          copper_delta: -40000,
          note: "Guild armorer",
          message: "Bought Breastplate x1 for 400 gp — Guild armorer",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 6, 10),
          kind: "item",
          event_type: "item_bought",
          ...ledgerItemRef("Rope of Climbing"),
          quantity_delta: 1,
          note: "Paid by party fund",
          message:
            "Bought Rope of Climbing x1 (200 gp, not deducted — Paid by party fund)",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 6, 10.5),
          kind: "item",
          event_type: "item_bought",
          ...ledgerItemRef("Rations (1 day)"),
          quantity_delta: 10,
          copper_delta: -500,
          note: "Market stalls",
          message: "Bought Rations (1 day) x10 for 5 gp — Market stalls",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 6, 11),
          kind: "currency",
          event_type: "currency_spent",
          copper_delta: -200,
          note: "Inn rooms and stabling",
          message: "Spent 2 gp — Inn rooms and stabling",
        },

        // Three days ago — the crypt delve.
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 3, 8),
          kind: "container",
          event_type: "container_created",
          storage_location_id: containerId(SAMPLE_CHEST_NAME),
          message: "Created container Camp Chest",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 3, 8.5),
          kind: "item",
          event_type: "item_transferred_in",
          ...ledgerItemRef("Signet Ring"),
          quantity_delta: 1,
          message: "Received Signet Ring x1 from Lyra",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 3, 9),
          kind: "item",
          event_type: "item_acquired",
          ...ledgerItemRef("Ruby Gemstone"),
          quantity_delta: 3,
          note: "Sunken crypt vault",
          message: "Looted Ruby Gemstone x3 — Sunken crypt vault",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 3, 9.5),
          kind: "item",
          event_type: "item_acquired",
          ...ledgerItemRef("Cloak of Protection"),
          quantity_delta: 1,
          note: "Hidden alcove",
          message: "Found Cloak of Protection x1 — Hidden alcove",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 3, 13),
          kind: "item",
          event_type: "item_used",
          ...ledgerItemRef("Potion of Cure Light Wounds"),
          quantity_delta: -1,
          message: "Used Potion of Cure Light Wounds",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 3, 17.5),
          kind: "item",
          event_type: "item_dropped",
          ...ledgerItemRef("Torch"),
          quantity_delta: -2,
          note: "Left lit in tunnel",
          message: "Dropped Torch x2 — Left lit in tunnel",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 3, 18),
          kind: "item",
          event_type: "item_used",
          ...ledgerItemRef("Torch"),
          quantity_delta: -1,
          message: "Used Torch",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 3, 19),
          kind: "currency",
          event_type: "currency_received",
          copper_delta: 7500,
          note: "Crypt bounty split",
          message: "Received 75 gp — Crypt bounty split",
        },

        // Yesterday — back in town.
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 1, 9),
          kind: "item",
          event_type: "item_sold",
          ...ledgerItemRef("Silver Trade Bar"),
          quantity_delta: -2,
          copper_delta: 1000,
          note: "Harbor broker",
          message: "Sold Silver Trade Bar x2 for 10 gp — Harbor broker",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 1, 9.5),
          kind: "item",
          event_type: "item_sold",
          ...ledgerItemRef("Ruby Gemstone"),
          quantity_delta: -1,
          note: "Split with party",
          message:
            "Sold Ruby Gemstone x1 (250 gp, not added to purse — Split with party)",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 1, 10),
          kind: "item",
          event_type: "item_bought",
          ...ledgerItemRef("Potion of Greater Healing"),
          quantity_delta: 2,
          copper_delta: -30000,
          note: "Apothecary",
          message:
            "Bought Potion of Greater Healing x2 for 300 gp — Apothecary",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 1, 12),
          kind: "item",
          event_type: "item_transferred_out",
          storage_location_id: containerId(SAMPLE_POUCH_NAME),
          quantity_delta: -1,
          message: "Transferred Scroll of Shield x1 to Lyra",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 1, 14),
          kind: "currency",
          event_type: "currency_spent",
          copper_delta: -1500,
          note: "Identify spell service",
          message: "Spent 15 gp — Identify spell service",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 1, 15),
          kind: "item",
          event_type: "item_deleted",
          ...ledgerItemRef("Crowbar"),
          quantity_delta: -1,
          message: "Deleted Crowbar",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 1, 15.25),
          kind: "item",
          event_type: "item_restored",
          ...ledgerItemRef("Crowbar"),
          quantity_delta: 1,
          message: "Restored Crowbar",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 1, 16),
          kind: "item",
          event_type: "item_deleted",
          ...ledgerItemRef("Worn Lantern"),
          quantity_delta: -1,
          message: "Deleted Worn Lantern",
        },

        // Today — still in town.
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 0, 0.25),
          kind: "currency",
          event_type: "currency_spent",
          copper_delta: -150,
          note: "Tavern rounds",
          message: "Spent 15 sp — Tavern rounds",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 0, 0.5),
          kind: "item",
          event_type: "item_used",
          ...ledgerItemRef("Arrows"),
          quantity_delta: -1,
          message: "Used Arrows",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 0, 0.75),
          kind: "item",
          event_type: "item_adjusted",
          ...ledgerItemRef("Potion of Cure Light Wounds"),
          quantity_delta: 2,
          message: "Adjusted Potion of Cure Light Wounds (+2)",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 0, 0.9),
          kind: "currency",
          event_type: "currency_adjusted",
          copper_delta: 350,
          note: "Recounted coin pouch",
          message: "Adjusted purse (+3 gp 5 sp) — Recounted coin pouch",
        },
        {
          character_id: characterId,
          timestamp: timestampOffset(nowMs, 0, 1),
          kind: "currency",
          event_type: "currency_received",
          copper_delta: 2500,
          note: "Escort contract",
          message: "Received 25 gp — Escort contract",
        },
      ])
      .run();

    return {
      id: characterId,
      name: SAMPLE_CHARACTER_NAME,
      status: existing === undefined ? "created" : "reloaded",
    };
  });

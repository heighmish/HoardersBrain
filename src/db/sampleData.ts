import { DEFAULT_CURRENCY_DEFINITIONS } from "@/constants/currencies";
import type { AppDatabase } from "@/db/DatabaseProvider";
import {
  DEFAULT_CONTAINER_NAME,
  insertContainerInTx,
  insertDefaultContainerInTx,
} from "@/db/repositories/containers";
import { seedDefaultCurrenciesInTx } from "@/db/repositories/currencies";
import { formatNoteSuffix } from "@/db/repositories/ledger";
import { loadWalletInTx, writePurseInTx } from "@/db/repositories/purse";
import { seedDefaultRaritiesInTx } from "@/db/repositories/rarities";
import {
  clearEnsuredTagsCache,
  seedDefaultTagsInTx,
  setItemTagsInTx,
} from "@/db/repositories/tags";
import {
  charactersTable,
  currencyDefinitionsTable,
  itemsTable,
  LedgerEventType,
  ledgerTable,
  rarityDefinitionsTable,
  storageLocationsTable,
  tagsTable,
} from "@/db/schema";
import type { CoinDenomination } from "@/utils/currency";
import {
  buildCurrencySystem,
  formatBaseInDenomination,
  formatSignedLedgerCopper,
} from "@/utils/currency";
import { eq } from "drizzle-orm";

const SAMPLE_CHARACTER_NAME = "Sample Character";
const SAMPLE_POUCH_NAME = "Pouch";
const SAMPLE_BAG_NAME = "Extra-dimensional Satchel";
const SAMPLE_CHEST_NAME = "Camp Chest";

type SampleContainerKey = "equipped" | "pouch" | "bag" | "chest";
type SampleItemValue = number | readonly [number, CoinDenomination];
type SampleRarity = "Uncommon" | "Rare" | "Very Rare";
type SampleItemOptions = { rarity?: SampleRarity; deletedDaysAgo?: number };
type SampleItemTuple = readonly [
  name: string,
  weight: number,
  quantity: number,
  tags: readonly string[],
  value?: SampleItemValue,
  opts?: SampleItemOptions,
];
type SampleContainerSpec = {
  key: SampleContainerKey;
  name: string;
  description: string | null;
  weight: number;
  isFixedWeight: boolean;
  carrying: boolean;
  rarity: SampleRarity | null;
};

const CONTAINER_NAME_BY_KEY: Record<SampleContainerKey, string> = {
  equipped: DEFAULT_CONTAINER_NAME,
  pouch: SAMPLE_POUCH_NAME,
  bag: SAMPLE_BAG_NAME,
  chest: SAMPLE_CHEST_NAME,
};

const SAMPLE_CONTAINERS: readonly SampleContainerSpec[] = [
  { key: "equipped", name: DEFAULT_CONTAINER_NAME, description: null, weight: 0, isFixedWeight: false, carrying: true, rarity: null },
  { key: "pouch", name: SAMPLE_POUCH_NAME, description: null, weight: 1, isFixedWeight: false, carrying: true, rarity: null },
  { key: "bag", name: SAMPLE_BAG_NAME, description: "Extra-dimensional space", weight: 15, isFixedWeight: true, carrying: true, rarity: "Uncommon" },
  { key: "chest", name: SAMPLE_CHEST_NAME, description: "Left at camp", weight: 25, isFixedWeight: false, carrying: false, rarity: null },
];

const SAMPLE_CONTAINER_KEYS = [
  "equipped",
  "pouch",
  "bag",
  "chest",
] as const satisfies readonly SampleContainerKey[];

const SAMPLE_BALANCES = {
  pp: 2,
  gp: 125,
  sp: 40,
  cp: 15,
} as const;

// Placeholder weights & values, not rules data: enough for column layout,
// encumbrance math, tags, rarity dots, and quick-use testing.
const SAMPLE_ITEMS_BY_CONTAINER: Record<
  SampleContainerKey,
  readonly SampleItemTuple[]
> = {
  equipped: [
    ["Breastplate", 20, 1, ["Armor"], 400],
    ["Greatsword", 6, 1, ["Weapon"], 50],
    ["Longbow", 2, 1, ["Weapon"], 50],
    ["Arrows", 0.05, 20, ["Ammunition"], 1],
    ["Warded Cloak", 1, 1, ["Armor", "Magic"], 500, { rarity: "Uncommon" }],
    ["Signet Ring", 0, 1, ["Misc"], 5],
  ],
  pouch: [
    ["Minor Healing Draught", 0.5, 3, ["Potion", "Magic"], 50, { rarity: "Uncommon" }],
    ["Ember Touch Scroll", 0.1, 2, ["Scroll", "Magic"], 75, { rarity: "Uncommon" }],
    ["Antidote Vial", 0.2, 2, ["Potion"], 50],
    ["Lockpicks", 1, 1, ["Tool"], 25],
    ["Tinderbox", 1, 1, ["Tool"], [5, "sp"]],
    ["Chalk", 0, 5, ["Misc"], [1, "cp"]],
  ],
  bag: [
    ["Rations (1 day)", 2, 7, ["Food & Drink"], [5, "sp"]],
    ["Waterskin", 5, 2, ["Food & Drink"], [2, "sp"]],
    ["Grasping Rope", 3, 1, ["Magic", "Tool"], 200, { rarity: "Uncommon" }],
    ["Torch", 1, 8, ["Consumable", "Tool"], [1, "cp"]],
    ["Greater Healing Draught", 0.5, 2, ["Potion", "Magic"], 150, { rarity: "Rare" }],
    ["Feather Step Scroll", 0.1, 1, ["Scroll", "Magic"], 60, { rarity: "Uncommon" }],
    ["Ruby Gemstone", 0.1, 3, ["Treasure"], 250, { rarity: "Rare" }],
    ["Crowbar", 5, 1, ["Tool"], 2],
  ],
  chest: [
    ["Two-Person Tent", 20, 1, ["Misc"], 2],
    ["Bedroll", 7, 1, ["Misc"], 1],
    ["Chain Mail (Spare)", 55, 1, ["Armor"], 75],
    ["Silver Trade Bar", 1, 4, ["Treasure"], 5],
    ["Sunsteel Blade Hilt", 1, 1, ["Weapon", "Magic"], undefined, { rarity: "Very Rare" }],
    ["Silvered Arrows", 0.05, 12, ["Ammunition"], 10, { rarity: "Uncommon" }],
    ["Worn Lantern", 2, 1, ["Misc"], 5, { deletedDaysAgo: 1 }],
  ],
};

type SampleDataResult = {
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
const timestampOffset = (nowMs: number, daysAgo: number, hoursAgo: number): string => {
  const dayStart = new Date(nowMs);
  dayStart.setHours(0, 0, 0, 0);
  dayStart.setDate(dayStart.getDate() - daysAgo);
  return new Date(Math.min(nowMs, dayStart.getTime() + hoursAgo * HOUR_MS))
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
};

const resolveItemValue = (
  value: SampleItemValue | undefined,
): { value: number | null; value_currency: CoinDenomination | null } => {
  if (value === undefined) {
    return { value: null, value_currency: null };
  }
  return typeof value === "number"
    ? { value, value_currency: "gp" }
    : { value: value[0], value_currency: value[1] };
};

/**
 * Ensures exactly one live sample character with its containers, items, and
 * ledger history. Reloading reuses the character row and replaces its contents,
 * so repeated runs do not pile up fixtures.
 */
export const loadSampleData = async (db: AppDatabase): Promise<SampleDataResult> =>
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
          .values({ name: SAMPLE_CHARACTER_NAME })
          .returning()
          .get();
        return created.character_id;
      }

      tx.delete(ledgerTable)
        .where(eq(ledgerTable.character_id, existing.character_id))
        .run();

      // Rarity tiers are hard-deleted, so references must clear first.
      for (const table of [itemsTable, storageLocationsTable]) {
        tx.update(table)
          .set({ rarity_id: null })
          .where(eq(table.character_id, existing.character_id))
          .run();
      }
      tx.delete(rarityDefinitionsTable)
        .where(eq(rarityDefinitionsTable.character_id, existing.character_id))
        .run();

      const deletedAt = new Date();
      for (const table of [
        itemsTable,
        storageLocationsTable,
        tagsTable,
        currencyDefinitionsTable,
      ]) {
        tx.update(table)
          .set({ deleted_at: deletedAt })
          .where(eq(table.character_id, existing.character_id))
          .run();
      }
      clearEnsuredTagsCache(existing.character_id);
      tx.update(charactersTable)
        .set({
          deleted_at: null,
          max_encumbrance: 100,
          weight_tracking: true,
        })
        .where(eq(charactersTable.character_id, existing.character_id))
        .run();
      return existing.character_id;
    })();

    seedDefaultCurrenciesInTx(tx, characterId);
    const rarityIdByName = seedDefaultRaritiesInTx(tx, characterId);
    const rarityId = (name: SampleRarity | null | undefined): number | null => {
      if (name === null || name === undefined) {
        return null;
      }
      const id = rarityIdByName.get(name);
      if (id === undefined) {
        throw new Error(`Sample rarity lookup failed: ${name}`);
      }
      return id;
    };
    writePurseInTx(
      tx,
      characterId,
      loadWalletInTx(tx, characterId),
      SAMPLE_BALANCES,
    );

    const system = buildCurrencySystem(DEFAULT_CURRENCY_DEFINITIONS);

    const insertedContainers = SAMPLE_CONTAINERS.map((spec) =>
      spec.key === "equipped"
        ? insertDefaultContainerInTx(tx, characterId)
        : insertContainerInTx(tx, {
            character_id: characterId,
            name: spec.name,
            description: spec.description,
            weight: spec.weight,
            is_fixed_weight: spec.isFixedWeight,
            carrying: spec.carrying,
            rarity_id: rarityId(spec.rarity),
            properties: null,
          }),
    );

    const containerId = (name: string): number => {
      const found = insertedContainers.find((container) => container.name === name);
      if (found === undefined) {
        throw new Error(`Sample container insert failed: ${name}`);
      }
      return found.storage_location_id;
    };

    const tagIdByName = seedDefaultTagsInTx(tx, characterId);
    const itemRefs = new Map<string, { item_id: number; storage_location_id: number }>();

    for (const containerKey of SAMPLE_CONTAINER_KEYS) {
      for (const [name, weight, quantity, tags, value, opts] of SAMPLE_ITEMS_BY_CONTAINER[
        containerKey
      ]) {
        const createdItem = tx
          .insert(itemsTable)
          .values({
            character_id: characterId,
            storage_location_id: containerId(CONTAINER_NAME_BY_KEY[containerKey]),
            name,
            description: null,
            weight,
            quantity,
            rarity_id: rarityId(opts?.rarity),
            ...resolveItemValue(value),
            deleted_at:
              opts?.deletedDaysAgo === undefined
                ? null
                : new Date(nowMs - opts.deletedDaysAgo * DAY_MS),
          })
          .returning()
          .get();

        itemRefs.set(name, {
          item_id: createdItem.item_id,
          storage_location_id: createdItem.storage_location_id,
        });

        const tagIds = tags.flatMap((tagName) => {
          const id = tagIdByName.get(tagName);
          return id === undefined ? [] : [id];
        });
        if (tagIds.length > 0) {
          setItemTagsInTx(tx, createdItem.item_id, tagIds);
        }
      }
    }

    const ledgerItemRef = (name: string): { item_id: number; storage_location_id: number } => {
      const ref = itemRefs.get(name);
      if (ref === undefined) {
        throw new Error(`Sample ledger item lookup failed: ${name}`);
      }
      return ref;
    };

    const qtyLabel = (name: string, quantity: number): string => `${name} x${quantity}`;
    type SampleLedgerEntry = typeof ledgerTable.$inferInsert;
    type LedgerSeed = Omit<SampleLedgerEntry, "character_id" | "timestamp">;

    const entry = (d: number, h: number, fields: LedgerSeed): SampleLedgerEntry => ({
      character_id: characterId, timestamp: timestampOffset(nowMs, d, h), ...fields,
    });

    const itemEntry = (
      d: number, h: number, event_type: LedgerEventType, name: string, quantity: number,
      message: string, extra?: { valueDelta?: number; note?: string },
    ): SampleLedgerEntry =>
      entry(d, h, {
        kind: "item", event_type, ...ledgerItemRef(name), quantity_delta: quantity,
        value_delta: extra?.valueDelta ?? null, note: extra?.note ?? null, message,
      });

    const added = (d: number, h: number, name: string): SampleLedgerEntry =>
      itemEntry(d, h, "item_acquired", name, 1, `Added ${name}`);

    const acquired = (d: number, h: number, verb: "Looted" | "Found", name: string, quantity: number, note: string): SampleLedgerEntry =>
      itemEntry(d, h, "item_acquired", name, quantity, `${verb} ${qtyLabel(name, quantity)}${formatNoteSuffix(note)}`, { note });

    const bought = (
      d: number, h: number, name: string, quantity: number, costCp: number,
      denomination: CoinDenomination, note: string, deducted = true,
    ): SampleLedgerEntry => {
      const cost = formatBaseInDenomination(system, costCp, denomination);
      return itemEntry(d, h, "item_bought", name, quantity, deducted
        ? `Bought ${qtyLabel(name, quantity)} for ${cost}${formatNoteSuffix(note)}`
        : `Bought ${qtyLabel(name, quantity)} (${cost}, not deducted${formatNoteSuffix(note)})`,
        { valueDelta: deducted ? -costCp : undefined, note });
    };

    const used = (d: number, h: number, name: string): SampleLedgerEntry =>
      itemEntry(d, h, "item_used", name, -1, `Used ${name}`);

    const sold = (
      d: number, h: number, name: string, quantity: number, priceCp: number,
      denomination: CoinDenomination, note: string, credited = true,
    ): SampleLedgerEntry => {
      const price = formatBaseInDenomination(system, priceCp, denomination);
      return itemEntry(d, h, "item_sold", name, -quantity, credited
        ? `Sold ${qtyLabel(name, quantity)} for ${price}${formatNoteSuffix(note)}`
        : `Sold ${qtyLabel(name, quantity)} (${price}, not added to purse${formatNoteSuffix(note)})`,
        { valueDelta: credited ? priceCp : undefined, note });
    };

    const dropped = (d: number, h: number, name: string, quantity: number, note: string): SampleLedgerEntry =>
      itemEntry(d, h, "item_dropped", name, -quantity, `Dropped ${qtyLabel(name, quantity)}${formatNoteSuffix(note)}`, { note });

    const deleted = (d: number, h: number, name: string): SampleLedgerEntry =>
      itemEntry(d, h, "item_deleted", name, -1, `Deleted ${name}`);

    const restored = (d: number, h: number, name: string): SampleLedgerEntry =>
      itemEntry(d, h, "item_restored", name, 1, `Restored ${name}`);

    const adjustedItem = (d: number, h: number, name: string, delta: number): SampleLedgerEntry =>
      itemEntry(d, h, "item_adjusted", name, delta, `Adjusted ${name} (${delta > 0 ? `+${delta}` : String(delta)})`);

    const transferredIn = (d: number, h: number, name: string, quantity: number, from: string): SampleLedgerEntry =>
      itemEntry(d, h, "item_transferred_in", name, quantity, `Received ${qtyLabel(name, quantity)} from ${from}`);

    const transferredOut = (
      d: number, h: number, name: string, quantity: number, to: string, storageLocationId: number,
    ): SampleLedgerEntry =>
      entry(d, h, {
        kind: "item", event_type: "item_transferred_out", storage_location_id: storageLocationId,
        quantity_delta: -quantity, value_delta: null, note: null,
        message: `Transferred ${qtyLabel(name, quantity)} to ${to}`,
      });

    const containerCreated = (d: number, h: number, name: string): SampleLedgerEntry =>
      entry(d, h, {
        kind: "container", event_type: "container_created",
        storage_location_id: containerId(name), message: `Created container ${name}`,
      });

    const currencyEntry = (
      d: number, h: number, event_type: LedgerEventType, valueDelta: number, note: string, amount: string,
    ): SampleLedgerEntry =>
      entry(d, h, { kind: "currency", event_type, value_delta: valueDelta, note, message: `${amount}${formatNoteSuffix(note)}` });

    const spent = (d: number, h: number, costCp: number, denomination: CoinDenomination, note: string): SampleLedgerEntry =>
      currencyEntry(d, h, "currency_spent", -costCp, note, `Spent ${formatBaseInDenomination(system, costCp, denomination)}`);

    const received = (d: number, h: number, amountCp: number, denomination: CoinDenomination, note: string): SampleLedgerEntry =>
      currencyEntry(d, h, "currency_received", amountCp, note, `Received ${formatBaseInDenomination(system, amountCp, denomination)}`);

    const adjustedPurse = (d: number, h: number, deltaCp: number, note: string): SampleLedgerEntry =>
      currencyEntry(d, h, "currency_adjusted", deltaCp, note, `Adjusted purse (${formatSignedLedgerCopper(system, deltaCp)})`);

    // Inserted oldest to newest so ledger_id order matches chronological order.
    tx.insert(ledgerTable)
      .values([
        // Eighteen days ago — campaign kickoff.
        added(18, 8.5, "Greatsword"),
        added(18, 9, "Longbow"),
        bought(18, 9.5, "Arrows", 20, 100, "gp", "Fletcher"),
        bought(18, 10, "Two-Person Tent", 1, 200, "gp", "Outfitter"),
        bought(18, 10.5, "Bedroll", 1, 100, "gp", "Outfitter"),
        bought(18, 11, "Tinderbox", 1, 50, "sp", "General store"),
        bought(18, 11.5, "Chalk", 5, 5, "cp", "General store"),
        spent(18, 13, 40, "sp", "Roadside lunch"),
        spent(18, 19, 150, "sp", "Wayfarer Inn"),

        // Fifteen days ago — borderland patrol.
        used(15, 8, "Rations (1 day)"),
        used(15, 10, "Arrows"),
        used(15, 10.5, "Arrows"),
        acquired(15, 12, "Looted", "Lockpicks", 1, "Bandit camp chest"),
        received(15, 12.5, 1850, "gp", "Bandit purse"),
        used(15, 15, "Waterskin"),
        spent(15, 18, 50, "sp", "Bridge toll"),
        spent(15, 20, 80, "sp", "Ale and stew"),

        // Twelve days ago — Old Mill ruins.
        bought(12, 9, "Crowbar", 1, 200, "gp", "Blacksmith"),
        bought(12, 11, "Antidote Vial", 2, 10000, "gp", "Herbalist"),
        used(12, 13.5, "Torch"),
        acquired(12, 15, "Looted", "Silver Trade Bar", 4, "Cellar lockbox"),
        acquired(12, 16, "Found", "Ember Touch Scroll", 2, "Wizard's desk"),
        used(12, 17.5, "Minor Healing Draught"),
        received(12, 19, 4500, "gp", "Miller's reward"),
        spent(12, 20.5, 300, "gp", "Armor repairs"),

        // Nine days ago — river crossing & bazaar.
        spent(9, 8.5, 100, "gp", "River ferry"),
        bought(9, 10, "Silvered Arrows", 12, 12000, "gp", "Silversmith"),
        acquired(9, 11.5, "Looted", "Chain Mail (Spare)", 1, "Mercenary salvage"),
        acquired(9, 13, "Found", "Feather Step Scroll", 1, "Tower study"),
        spent(9, 14.5, 500, "gp", "Gatehouse bribe"),
        acquired(9, 16, "Found", "Sunsteel Blade Hilt", 1, "Reliquary vault"),
        used(9, 17.5, "Rations (1 day)"),
        received(9, 19, 12000, "gp", "Guild commission"),
        spent(9, 21, 250, "gp", "Inn room and bath"),

        // Six days ago — outfitting for the expedition.
        containerCreated(6, 9, SAMPLE_BAG_NAME),
        bought(6, 9.5, "Breastplate", 1, 40000, "gp", "Guild armorer"),
        bought(6, 10, "Grasping Rope", 1, 20000, "gp", "Paid by party fund", false),
        bought(6, 10.5, "Rations (1 day)", 10, 500, "gp", "Market stalls"),
        spent(6, 11, 200, "gp", "Inn rooms and stabling"),

        // Three days ago — the crypt delve.
        containerCreated(3, 8, SAMPLE_CHEST_NAME),
        transferredIn(3, 8.5, "Signet Ring", 1, "Lyra"),
        acquired(3, 9, "Looted", "Ruby Gemstone", 3, "Sunken crypt vault"),
        acquired(3, 9.5, "Found", "Warded Cloak", 1, "Hidden alcove"),
        used(3, 13, "Minor Healing Draught"),
        dropped(3, 17.5, "Torch", 2, "Left lit in tunnel"),
        used(3, 18, "Torch"),
        received(3, 19, 7500, "gp", "Crypt bounty split"),

        // Yesterday — back in town.
        sold(1, 9, "Silver Trade Bar", 2, 1000, "gp", "Harbor broker"),
        sold(1, 9.5, "Ruby Gemstone", 1, 25000, "gp", "Split with party", false),
        bought(1, 10, "Greater Healing Draught", 2, 30000, "gp", "Apothecary"),
        transferredOut(1, 12, "Shielding Scroll", 1, "Lyra", containerId(SAMPLE_POUCH_NAME)),
        spent(1, 14, 1500, "gp", "Appraisal service"),
        deleted(1, 15, "Crowbar"),
        restored(1, 15.25, "Crowbar"),
        deleted(1, 16, "Worn Lantern"),

        // Today — still in town.
        spent(0, 0.25, 150, "sp", "Tavern rounds"),
        used(0, 0.5, "Arrows"),
        adjustedItem(0, 0.75, "Minor Healing Draught", 2),
        adjustedPurse(0, 0.9, 350, "Recounted coin pouch"),
        received(0, 1, 2500, "gp", "Escort contract"),
      ])
      .run();

    return {
      id: characterId,
      name: SAMPLE_CHARACTER_NAME,
      status: existing === undefined ? "created" : "reloaded",
    };
  });

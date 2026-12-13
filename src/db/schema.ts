import { Rarity } from "@/constants/databaseTypes";
import type { ItemAttributeValues } from "@/utils/attributes";
import { sql } from "drizzle-orm/sql";
import {
  AnySQLiteColumn,
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  real,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const charactersTable = sqliteTable("characters", {
  character_id: integer("character_id").primaryKey(),
  name: text("name").notNull(),
  max_encumbrance: integer("max_encumbrance").default(100).notNull(),
  weight_tracking: integer("weight_tracking", { mode: "boolean" })
    .default(true)
    .notNull(),
  deleted_at: integer("deleted_at", { mode: "timestamp_ms" }),
});

export const itemsTable = sqliteTable(
  "items",
  {
    item_id: integer("item_id").primaryKey(),
    storage_location_id: integer("storage_location_id")
      .references(() => storageLocationsTable.storage_location_id)
      .notNull(),
    character_id: integer("character_id")
      .references(() => charactersTable.character_id)
      .notNull(),
    name: text("name").notNull(),
    description: text("description"),
    weight: real("weight").notNull(),
    rarity: text("rarity").$type<Rarity>().notNull().default("Common"),
    properties: text("properties", { mode: "json" }).$type<ItemAttributeValues>(),
    quantity: integer("quantity").default(1).notNull(),
    value: real("value"),
    value_currency: text("value_currency"),
    deleted_at: integer("deleted_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("idx_items_char_storage").on(
      table.character_id,
      table.storage_location_id,
    ),
    check("items_weight_nonnegative", sql`${table.weight} >= 0`),
    check(
      "items_value_nonnegative",
      sql`${table.value} IS NULL OR ${table.value} >= 0`,
    ),
    check(
      "items_rarity_valid",
      sql`${table.rarity} IN ('Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary')`,
    ),
  ],
);

export const storageLocationsTable = sqliteTable(
  "storage_locations",
  {
    storage_location_id: integer("storage_location_id").primaryKey(),
    character_id: integer("character_id")
      .references(() => charactersTable.character_id)
      .notNull(),
    name: text("name").notNull(),
    description: text("description"),
    weight: real("weight").notNull(),
    is_fixed_weight: integer("is_fixed_weight", {
      mode: "boolean",
    })
      .default(false)
      .notNull(),
    carrying: integer("carrying", { mode: "boolean" }).default(false).notNull(),
    rarity: text("rarity").$type<Rarity>().notNull().default("Common"),
    properties: text("properties", { mode: "json" }),
    deleted_at: integer("deleted_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("idx_storage_char").on(table.character_id),
    check("storage_weight_nonnegative", sql`${table.weight} >= 0`),
    check(
      "storage_rarity_valid",
      sql`${table.rarity} IN ('Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary')`,
    ),
  ],
);

export const currencyDefinitionsTable = sqliteTable(
  "currency_definitions",
  {
    currency_id: integer("currency_id").primaryKey(),
    character_id: integer("character_id")
      .references(() => charactersTable.character_id)
      .notNull(),
    name: text("name").notNull(),
    abbreviation: text("abbreviation").notNull(),
    // How many of the character's smallest coin one of this coin is worth.
    unit_value: integer("unit_value").default(1).notNull(),
    is_primary: integer("is_primary", { mode: "boolean" })
      .default(false)
      .notNull(),
    is_exchangeable: integer("is_exchangeable", { mode: "boolean" })
      .default(true)
      .notNull(),
    sort_order: integer("sort_order").default(0).notNull(),
    deleted_at: integer("deleted_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("idx_currency_definitions_char").on(table.character_id),
    uniqueIndex("uq_currency_definitions_char_abbr_active")
      .on(table.character_id, sql`lower(${table.abbreviation})`)
      .where(sql`${table.deleted_at} IS NULL`),
    uniqueIndex("uq_currency_definitions_char_primary_active")
      .on(table.character_id)
      .where(sql`${table.is_primary} = 1 AND ${table.deleted_at} IS NULL`),
    check(
      "currency_definitions_unit_value_positive",
      sql`${table.unit_value} > 0`,
    ),
  ],
);

// character_id duplicates the definition's owner so balances can be live-queried
// per character without a join.
export const currencyBalancesTable = sqliteTable(
  "currency_balances",
  {
    character_id: integer("character_id")
      .references(() => charactersTable.character_id)
      .notNull(),
    currency_id: integer("currency_id")
      .references(() => currencyDefinitionsTable.currency_id)
      .notNull(),
    amount: integer("amount").default(0).notNull(),
  },
  (table) => [primaryKey({ columns: [table.character_id, table.currency_id] })],
);

export type LedgerKind = "item" | "currency" | "container";

export type LedgerEventType =
  | "item_acquired"
  | "item_bought"
  | "item_used"
  | "item_sold"
  | "item_dropped"
  | "item_deleted"
  | "item_restored"
  | "item_adjusted"
  | "item_transferred_out"
  | "item_transferred_in"
  | "currency_spent"
  | "currency_received"
  | "currency_adjusted"
  | "container_created"
  | "container_deleted"
  | "container_restored";

export const ledgerTable = sqliteTable(
  "ledger",
  {
    ledger_id: integer("ledger_id").primaryKey(),
    message: text("message").notNull(),
    character_id: integer("character_id").references(
      () => charactersTable.character_id,
    ),
    timestamp: text().default(sql`(CURRENT_TIMESTAMP)`),
    kind: text("kind").$type<LedgerKind>().notNull().default("item"),
    event_type: text("event_type").$type<LedgerEventType>(),
    item_id: integer("item_id").references(() => itemsTable.item_id),
    storage_location_id: integer("storage_location_id").references(
      () => storageLocationsTable.storage_location_id,
    ),
    quantity_delta: integer("quantity_delta"),
    // Signed amount in the character's smallest coin (unit_value = 1); cp by default.
    value_delta: integer("copper_delta"),
    note: text("note"),
  },
  (table) => [
    index("idx_ledger_char_time").on(
      table.character_id,
      table.timestamp,
      table.ledger_id,
    ),
    index("idx_ledger_item").on(table.item_id),
    index("idx_ledger_storage").on(table.storage_location_id),
  ],
);

export const tagsTable = sqliteTable(
  "tags",
  {
    tag_id: integer("tag_id").primaryKey(),
    // Null character_id denotes a global tag shared across all characters.
    character_id: integer("character_id").references(
      () => charactersTable.character_id,
    ),
    name: text("name").notNull(),
    parent_tag_id: integer("parent_tag_id").references(
      (): AnySQLiteColumn => tagsTable.tag_id,
    ),
    is_usable: integer("is_usable", { mode: "boolean" })
      .default(false)
      .notNull(),
    sort_order: integer("sort_order").default(0).notNull(),
    deleted_at: integer("deleted_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("idx_tags_char").on(table.character_id),
    index("idx_tags_parent").on(table.parent_tag_id),
    uniqueIndex("uq_tags_char_name_active")
      .on(table.character_id, sql`lower(${table.name})`)
      .where(sql`${table.character_id} IS NOT NULL AND ${table.deleted_at} IS NULL`),
    uniqueIndex("uq_tags_global_name_active")
      .on(sql`lower(${table.name})`)
      .where(sql`${table.character_id} IS NULL AND ${table.deleted_at} IS NULL`),
    check(
      "tags_no_self_parent",
      sql`${table.parent_tag_id} IS NULL OR ${table.parent_tag_id} != ${table.tag_id}`,
    ),
  ],
);

export const itemTagsTable = sqliteTable(
  "item_tags",
  {
    item_id: integer("item_id")
      .references(() => itemsTable.item_id)
      .notNull(),
    tag_id: integer("tag_id")
      .references(() => tagsTable.tag_id)
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.item_id, table.tag_id] }),
    index("idx_item_tags_tag_item").on(table.tag_id, table.item_id),
  ],
);

export const itemTemplatesTable = sqliteTable(
  "item_templates",
  {
    template_id: integer("template_id").primaryKey(),
    name: text("name").notNull(),
    description: text("description"),
    weight: real("weight").notNull().default(0),
    rarity: text("rarity").$type<Rarity>().notNull().default("Common"),
    value: real("value"),
    value_currency: text("value_currency"),
    default_tags: text("default_tags", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    updated_at: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_item_templates_name").on(sql`lower(${table.name})`),
    check("item_templates_weight_nonnegative", sql`${table.weight} >= 0`),
    check(
      "item_templates_value_nonnegative",
      sql`${table.value} IS NULL OR ${table.value} >= 0`,
    ),
    check(
      "item_templates_rarity_valid",
      sql`${table.rarity} IN ('Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary')`,
    ),
  ],
);

export type AttributeValueType = "boolean" | "number" | "text";

export const attributeDefinitionsTable = sqliteTable(
  "attribute_definitions",
  {
    attribute_id: integer("attribute_id").primaryKey(),
    character_id: integer("character_id").references(
      () => charactersTable.character_id,
    ),
    name: text("name").notNull(),
    value_type: text("value_type").$type<AttributeValueType>().notNull(),
    sort_order: integer("sort_order").default(0).notNull(),
    deleted_at: integer("deleted_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("idx_attribute_definitions_char").on(table.character_id),
    uniqueIndex("uq_attribute_definitions_char_name_active")
      .on(table.character_id, sql`lower(${table.name})`)
      .where(
        sql`${table.character_id} IS NOT NULL AND ${table.deleted_at} IS NULL`,
      ),
    uniqueIndex("uq_attribute_definitions_global_name_active")
      .on(sql`lower(${table.name})`)
      .where(sql`${table.character_id} IS NULL AND ${table.deleted_at} IS NULL`),
    check(
      "attribute_definitions_value_type_valid",
      sql`${table.value_type} IN ('boolean', 'number', 'text')`,
    ),
  ],
);

export type Character = typeof charactersTable.$inferSelect;
export type Storage = typeof storageLocationsTable.$inferSelect;
export type Item = typeof itemsTable.$inferSelect;
export type Ledger = typeof ledgerTable.$inferSelect;
export type Tag = typeof tagsTable.$inferSelect;
export type ItemTag = typeof itemTagsTable.$inferSelect;
export type ItemTemplate = typeof itemTemplatesTable.$inferSelect;
export type CurrencyDefinition = typeof currencyDefinitionsTable.$inferSelect;
export type CurrencyBalance = typeof currencyBalancesTable.$inferSelect;
export type AttributeDefinition = typeof attributeDefinitionsTable.$inferSelect;

export const schema = {
  charactersTable,
  itemsTable,
  storageLocationsTable,
  ledgerTable,
  tagsTable,
  itemTagsTable,
  itemTemplatesTable,
  currencyDefinitionsTable,
  currencyBalancesTable,
  attributeDefinitionsTable,
};

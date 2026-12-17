CREATE TABLE `rarity_definitions` (
	`rarity_id` integer PRIMARY KEY NOT NULL,
	`character_id` integer NOT NULL,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`character_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_rarity_definitions_char` ON `rarity_definitions` (`character_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_rarity_definitions_char_name` ON `rarity_definitions` (`character_id`,lower("name"));--> statement-breakpoint
-- Data migration: seed the default tiers for every character (soft-deleted ones too,
-- so restored characters keep their rarities). Guarded so a re-run never duplicates rows.
INSERT INTO `rarity_definitions` (`character_id`, `name`, `color`, `sort_order`)
SELECT c.`character_id`, d.`name`, d.`color`, d.`sort_order`
FROM `characters` c
CROSS JOIN (
	SELECT 'Common' AS `name`, 'emerald' AS `color`, 0 AS `sort_order`
	UNION ALL SELECT 'Uncommon', 'sapphire', 1
	UNION ALL SELECT 'Rare', 'amethyst', 2
	UNION ALL SELECT 'Very Rare', 'slate', 3
	UNION ALL SELECT 'Legendary', 'amber', 4
) d
WHERE NOT EXISTS (
	SELECT 1 FROM `rarity_definitions` x
	WHERE x.`character_id` = c.`character_id`
		AND lower(x.`name`) = lower(d.`name`)
)
ORDER BY c.`character_id`, d.`sort_order`;
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_item_templates` (
	`template_id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`weight` real DEFAULT 0 NOT NULL,
	`rarity` text,
	`value` real,
	`value_currency` text,
	`default_tags` text DEFAULT '[]' NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "item_templates_weight_nonnegative" CHECK("__new_item_templates"."weight" >= 0),
	CONSTRAINT "item_templates_value_nonnegative" CHECK("__new_item_templates"."value" IS NULL OR "__new_item_templates"."value" >= 0)
);
--> statement-breakpoint
-- 'Common' was the implicit default, so it becomes "no rarity".
INSERT INTO `__new_item_templates`("template_id", "name", "description", "weight", "rarity", "value", "value_currency", "default_tags", "updated_at") SELECT "template_id", "name", "description", "weight", CASE WHEN "rarity" = 'Common' THEN NULL ELSE "rarity" END, "value", "value_currency", "default_tags", "updated_at" FROM `item_templates`;--> statement-breakpoint
DROP TABLE `item_templates`;--> statement-breakpoint
ALTER TABLE `__new_item_templates` RENAME TO `item_templates`;--> statement-breakpoint
CREATE UNIQUE INDEX `uq_item_templates_name` ON `item_templates` (lower("name"));--> statement-breakpoint
CREATE TABLE `__new_items` (
	`item_id` integer PRIMARY KEY NOT NULL,
	`storage_location_id` integer NOT NULL,
	`character_id` integer NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`weight` real NOT NULL,
	`rarity_id` integer,
	`properties` text,
	`quantity` integer DEFAULT 1 NOT NULL,
	`value` real,
	`value_currency` text,
	`deleted_at` integer,
	FOREIGN KEY (`storage_location_id`) REFERENCES `storage_locations`(`storage_location_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`character_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`rarity_id`) REFERENCES `rarity_definitions`(`rarity_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "items_weight_nonnegative" CHECK("__new_items"."weight" >= 0),
	CONSTRAINT "items_value_nonnegative" CHECK("__new_items"."value" IS NULL OR "__new_items"."value" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_items`("item_id", "storage_location_id", "character_id", "name", "description", "weight", "rarity_id", "properties", "quantity", "value", "value_currency", "deleted_at") SELECT "item_id", "storage_location_id", "character_id", "name", "description", "weight", (SELECT r.`rarity_id` FROM `rarity_definitions` r WHERE r.`character_id` = `items`.`character_id` AND lower(r.`name`) = lower(`items`.`rarity`) AND `items`.`rarity` != 'Common'), "properties", "quantity", "value", "value_currency", "deleted_at" FROM `items`;--> statement-breakpoint
DROP TABLE `items`;--> statement-breakpoint
ALTER TABLE `__new_items` RENAME TO `items`;--> statement-breakpoint
CREATE INDEX `idx_items_char_storage` ON `items` (`character_id`,`storage_location_id`);--> statement-breakpoint
CREATE TABLE `__new_storage_locations` (
	`storage_location_id` integer PRIMARY KEY NOT NULL,
	`character_id` integer NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`weight` real NOT NULL,
	`is_fixed_weight` integer DEFAULT false NOT NULL,
	`carrying` integer DEFAULT false NOT NULL,
	`rarity_id` integer,
	`properties` text,
	`deleted_at` integer,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`character_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`rarity_id`) REFERENCES `rarity_definitions`(`rarity_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "storage_weight_nonnegative" CHECK("__new_storage_locations"."weight" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_storage_locations`("storage_location_id", "character_id", "name", "description", "weight", "is_fixed_weight", "carrying", "rarity_id", "properties", "deleted_at") SELECT "storage_location_id", "character_id", "name", "description", "weight", "is_fixed_weight", "carrying", (SELECT r.`rarity_id` FROM `rarity_definitions` r WHERE r.`character_id` = `storage_locations`.`character_id` AND lower(r.`name`) = lower(`storage_locations`.`rarity`) AND `storage_locations`.`rarity` != 'Common'), "properties", "deleted_at" FROM `storage_locations`;--> statement-breakpoint
DROP TABLE `storage_locations`;--> statement-breakpoint
ALTER TABLE `__new_storage_locations` RENAME TO `storage_locations`;--> statement-breakpoint
CREATE INDEX `idx_storage_char` ON `storage_locations` (`character_id`);--> statement-breakpoint
PRAGMA foreign_keys=ON;

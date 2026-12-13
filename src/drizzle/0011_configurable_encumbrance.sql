CREATE TABLE `encumbrance_bands` (
	`band_id` integer PRIMARY KEY NOT NULL,
	`character_id` integer NOT NULL,
	`label` text NOT NULL,
	`threshold_ratio` real NOT NULL,
	`tone` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`character_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "encumbrance_bands_threshold_nonnegative" CHECK("encumbrance_bands"."threshold_ratio" >= 0),
	CONSTRAINT "encumbrance_bands_tone_valid" CHECK("encumbrance_bands"."tone" IN ('success', 'warning', 'error', 'accent'))
);
--> statement-breakpoint
CREATE INDEX `idx_encumbrance_bands_char` ON `encumbrance_bands` (`character_id`);--> statement-breakpoint
ALTER TABLE `characters` ADD `encumbrance_stat_name` text;--> statement-breakpoint
ALTER TABLE `characters` ADD `encumbrance_stat_value` integer;--> statement-breakpoint
ALTER TABLE `characters` ADD `encumbrance_stat_multiplier` real;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_storage_locations` (
	`storage_location_id` integer PRIMARY KEY NOT NULL,
	`character_id` integer NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`weight` real NOT NULL,
	`is_fixed_weight` integer DEFAULT false NOT NULL,
	`carrying` integer DEFAULT false NOT NULL,
	`max_capacity` real,
	`rarity` text DEFAULT 'Common' NOT NULL,
	`properties` text,
	`deleted_at` integer,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`character_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "storage_weight_nonnegative" CHECK("weight" >= 0),
	CONSTRAINT "storage_max_capacity_positive" CHECK("max_capacity" IS NULL OR "max_capacity" > 0),
	CONSTRAINT "storage_rarity_valid" CHECK("rarity" IN ('Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary'))
);
--> statement-breakpoint
INSERT INTO `__new_storage_locations`("storage_location_id", "character_id", "name", "description", "weight", "is_fixed_weight", "carrying", "max_capacity", "rarity", "properties", "deleted_at") SELECT "storage_location_id", "character_id", "name", "description", "weight", "is_fixed_weight", "carrying", NULL, "rarity", "properties", "deleted_at" FROM `storage_locations`;--> statement-breakpoint
DROP TABLE `storage_locations`;--> statement-breakpoint
ALTER TABLE `__new_storage_locations` RENAME TO `storage_locations`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `idx_storage_char` ON `storage_locations` (`character_id`);--> statement-breakpoint
-- Data migration: seed the 3 default encumbrance bands for every existing
-- character that has no bands yet (soft-deleted ones too, so nothing is lost).
-- Guarded so a re-run never duplicates rows.
INSERT INTO `encumbrance_bands` (`character_id`, `label`, `threshold_ratio`, `tone`, `sort_order`)
SELECT c.`character_id`, d.`label`, d.`threshold_ratio`, d.`tone`, d.`sort_order`
FROM `characters` c
CROSS JOIN (
	SELECT 'Normal' AS `label`, 0.0 AS `threshold_ratio`, 'success' AS `tone`, 0 AS `sort_order`
	UNION ALL SELECT 'Encumbered', 1.0, 'warning', 1
	UNION ALL SELECT 'Overloaded', 1.5, 'error', 2
) d
WHERE NOT EXISTS (
	SELECT 1 FROM `encumbrance_bands` x
	WHERE x.`character_id` = c.`character_id`
)
ORDER BY c.`character_id`, d.`sort_order`;
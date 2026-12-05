PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_currency_definitions` (
	`currency_id` integer PRIMARY KEY NOT NULL,
	`character_id` integer NOT NULL,
	`name` text NOT NULL,
	`abbreviation` text NOT NULL,
	`unit_value` integer DEFAULT 1 NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`is_exchangeable` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`character_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "currency_definitions_unit_value_positive" CHECK("unit_value" > 0)
);
--> statement-breakpoint
INSERT INTO `__new_currency_definitions`("currency_id", "character_id", "name", "abbreviation", "unit_value", "is_primary", "is_exchangeable", "sort_order", "deleted_at") SELECT "currency_id", "character_id", "name", "abbreviation", "unit_value", "is_primary", "is_exchangeable", "sort_order", "deleted_at" FROM `currency_definitions`;--> statement-breakpoint
DROP TABLE `currency_definitions`;--> statement-breakpoint
ALTER TABLE `__new_currency_definitions` RENAME TO `currency_definitions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `idx_currency_definitions_char` ON `currency_definitions` (`character_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_currency_definitions_char_abbr_active` ON `currency_definitions` (`character_id`,lower("abbreviation")) WHERE "currency_definitions"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `uq_currency_definitions_char_primary_active` ON `currency_definitions` (`character_id`) WHERE "currency_definitions"."is_primary" = 1 AND "currency_definitions"."deleted_at" IS NULL;
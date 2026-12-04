CREATE TABLE `item_templates` (
	`template_id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`weight` real DEFAULT 0 NOT NULL,
	`rarity` text DEFAULT 'Common' NOT NULL,
	`value` real,
	`value_currency` text,
	`default_tags` text DEFAULT '[]' NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "item_templates_weight_nonnegative" CHECK("item_templates"."weight" >= 0),
	CONSTRAINT "item_templates_value_nonnegative" CHECK("item_templates"."value" IS NULL OR "item_templates"."value" >= 0),
	CONSTRAINT "item_templates_rarity_valid" CHECK("item_templates"."rarity" IN ('Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_item_templates_name` ON `item_templates` (lower("name"));
CREATE TABLE `attribute_definitions` (
	`attribute_id` integer PRIMARY KEY NOT NULL,
	`character_id` integer,
	`name` text NOT NULL,
	`value_type` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`character_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "attribute_definitions_value_type_valid" CHECK("attribute_definitions"."value_type" IN ('boolean', 'number', 'text'))
);
--> statement-breakpoint
CREATE INDEX `idx_attribute_definitions_char` ON `attribute_definitions` (`character_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_attribute_definitions_char_name_active` ON `attribute_definitions` (`character_id`,lower("name")) WHERE "attribute_definitions"."character_id" IS NOT NULL AND "attribute_definitions"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `uq_attribute_definitions_global_name_active` ON `attribute_definitions` (lower("name")) WHERE "attribute_definitions"."character_id" IS NULL AND "attribute_definitions"."deleted_at" IS NULL;--> statement-breakpoint
-- Data migration: seed default Attunement attribute for every existing character
-- that does not already have an active or deleted Attunement attribute.
INSERT INTO `attribute_definitions` (`character_id`, `name`, `value_type`, `sort_order`)
SELECT c.`character_id`, 'Attunement', 'boolean', 0
FROM `characters` c
WHERE NOT EXISTS (
	SELECT 1 FROM `attribute_definitions` x
	WHERE x.`character_id` = c.`character_id`
		AND lower(x.`name`) = 'attunement'
)
ORDER BY c.`character_id`;
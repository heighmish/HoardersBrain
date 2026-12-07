CREATE TABLE `currency_balances` (
	`character_id` integer NOT NULL,
	`currency_id` integer NOT NULL,
	`amount` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`character_id`, `currency_id`),
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`character_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`currency_id`) REFERENCES `currency_definitions`(`currency_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `currency_definitions` (
	`currency_id` integer PRIMARY KEY NOT NULL,
	`character_id` integer NOT NULL,
	`name` text NOT NULL,
	`abbreviation` text NOT NULL,
	`value_in_gold` real NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`character_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "currency_definitions_value_positive" CHECK("currency_definitions"."value_in_gold" > 0)
);
--> statement-breakpoint
CREATE INDEX `idx_currency_definitions_char` ON `currency_definitions` (`character_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_currency_definitions_char_abbr_active` ON `currency_definitions` (`character_id`,lower("abbreviation")) WHERE "currency_definitions"."deleted_at" IS NULL;--> statement-breakpoint
-- Data migration: seed the default coin set for every character (soft-deleted ones too,
-- so nothing is lost) and carry balances over before the legacy columns drop.
-- Guarded so a re-run never duplicates rows.
INSERT INTO `currency_definitions` (`character_id`, `name`, `abbreviation`, `value_in_gold`, `sort_order`)
SELECT c.`character_id`, d.`name`, d.`abbreviation`, d.`value_in_gold`, d.`sort_order`
FROM `characters` c
CROSS JOIN (
	SELECT 'Platinum' AS `name`, 'pp' AS `abbreviation`, 10.0 AS `value_in_gold`, 0 AS `sort_order`
	UNION ALL SELECT 'Gold', 'gp', 1.0, 1
	UNION ALL SELECT 'Silver', 'sp', 0.1, 2
	UNION ALL SELECT 'Copper', 'cp', 0.01, 3
) d
WHERE NOT EXISTS (
	SELECT 1 FROM `currency_definitions` x
	WHERE x.`character_id` = c.`character_id`
		AND lower(x.`abbreviation`) = d.`abbreviation`
		AND x.`deleted_at` IS NULL
)
ORDER BY c.`character_id`, d.`sort_order`;
--> statement-breakpoint
INSERT OR IGNORE INTO `currency_balances` (`character_id`, `currency_id`, `amount`)
SELECT d.`character_id`, d.`currency_id`,
	CASE d.`abbreviation`
		WHEN 'pp' THEN c.`platinum`
		WHEN 'gp' THEN c.`gold`
		WHEN 'sp' THEN c.`silver`
		WHEN 'cp' THEN c.`copper`
	END
FROM `currency_definitions` d
INNER JOIN `characters` c ON c.`character_id` = d.`character_id`
WHERE d.`deleted_at` IS NULL AND d.`abbreviation` IN ('pp', 'gp', 'sp', 'cp');
--> statement-breakpoint
ALTER TABLE `characters` DROP COLUMN `copper`;--> statement-breakpoint
ALTER TABLE `characters` DROP COLUMN `silver`;--> statement-breakpoint
ALTER TABLE `characters` DROP COLUMN `gold`;--> statement-breakpoint
ALTER TABLE `characters` DROP COLUMN `platinum`;
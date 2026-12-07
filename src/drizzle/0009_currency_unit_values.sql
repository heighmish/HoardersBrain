ALTER TABLE `currency_definitions` ADD `unit_value` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `currency_definitions` ADD `is_primary` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `currency_definitions` ADD `is_exchangeable` integer DEFAULT true NOT NULL;--> statement-breakpoint
-- Data step: every existing row is a seeded default coin, so value_in_gold * 100 is
-- its value in copper pieces (cp 1, sp 10, gp 100, pp 1000). The safety net is
-- guarded so a re-run never marks a second active primary.
UPDATE `currency_definitions`
SET `unit_value` = CAST(ROUND(`value_in_gold` * 100) AS INTEGER);--> statement-breakpoint
UPDATE `currency_definitions`
SET `is_primary` = 1
WHERE `value_in_gold` = 1 AND `deleted_at` IS NULL;--> statement-breakpoint
UPDATE `currency_definitions`
SET `is_primary` = 1
WHERE `deleted_at` IS NULL
	AND `currency_id` = (
		SELECT x.`currency_id` FROM `currency_definitions` x
		WHERE x.`character_id` = `currency_definitions`.`character_id`
			AND x.`deleted_at` IS NULL
		ORDER BY x.`sort_order`, x.`currency_id`
		LIMIT 1
	)
	AND NOT EXISTS (
		SELECT 1 FROM `currency_definitions` p
		WHERE p.`character_id` = `currency_definitions`.`character_id`
			AND p.`deleted_at` IS NULL
			AND p.`is_primary` = 1
	);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_currency_definitions_char_primary_active` ON `currency_definitions` (`character_id`) WHERE "currency_definitions"."is_primary" = 1 AND "currency_definitions"."deleted_at" IS NULL;

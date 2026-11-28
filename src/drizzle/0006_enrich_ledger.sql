ALTER TABLE `ledger` ADD `kind` text DEFAULT 'item' NOT NULL;--> statement-breakpoint
ALTER TABLE `ledger` ADD `event_type` text;--> statement-breakpoint
ALTER TABLE `ledger` ADD `item_id` integer REFERENCES items(item_id);--> statement-breakpoint
ALTER TABLE `ledger` ADD `storage_location_id` integer REFERENCES storage_locations(storage_location_id);--> statement-breakpoint
ALTER TABLE `ledger` ADD `quantity_delta` integer;--> statement-breakpoint
ALTER TABLE `ledger` ADD `copper_delta` integer;--> statement-breakpoint
ALTER TABLE `ledger` ADD `note` text;--> statement-breakpoint
CREATE INDEX `idx_ledger_char_time` ON `ledger` (`character_id`,`timestamp`,`ledger_id`);--> statement-breakpoint
CREATE INDEX `idx_ledger_item` ON `ledger` (`item_id`);--> statement-breakpoint
CREATE INDEX `idx_ledger_storage` ON `ledger` (`storage_location_id`);
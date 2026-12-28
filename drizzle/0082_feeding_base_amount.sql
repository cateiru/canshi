ALTER TABLE `feeding_preset_items` ADD `base_amount` real;--> statement-breakpoint
ALTER TABLE `feeding_presets` ADD `given_amount_rate` real;--> statement-breakpoint
ALTER TABLE `feeding_presets` ADD `leftover_rate` real;--> statement-breakpoint
ALTER TABLE `feeding_record_items` ADD `base_amount` real;--> statement-breakpoint
ALTER TABLE `feeding_records` ADD `given_amount_rate` real;--> statement-breakpoint
ALTER TABLE `feeding_records` ADD `leftover_rate` real;
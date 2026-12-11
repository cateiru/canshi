DROP INDEX `inquiries_last_message_sender_last_message_at_idx`;--> statement-breakpoint
ALTER TABLE `inquiries` ADD `status` text DEFAULT 'open' NOT NULL;--> statement-breakpoint
ALTER TABLE `inquiries` ADD `closed_at` integer;--> statement-breakpoint
ALTER TABLE `inquiries` ADD `closed_by` text;--> statement-breakpoint
CREATE INDEX `inquiries_status_last_message_sender_last_message_at_idx` ON `inquiries` (`status`,`last_message_sender`,`last_message_at`);
CREATE TABLE `inquiries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`last_message_sender` text NOT NULL,
	`last_message_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `inquiries_user_id_last_message_at_idx` ON `inquiries` (`user_id`,`last_message_at`);--> statement-breakpoint
CREATE INDEX `inquiries_last_message_sender_last_message_at_idx` ON `inquiries` (`last_message_sender`,`last_message_at`);--> statement-breakpoint
CREATE TABLE `inquiry_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`inquiry_id` text NOT NULL,
	`sender` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`inquiry_id`) REFERENCES `inquiries`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `inquiry_messages_inquiry_id_created_at_idx` ON `inquiry_messages` (`inquiry_id`,`created_at`);
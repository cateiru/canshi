CREATE TABLE `announcements` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`sends_push` integer NOT NULL,
	`sends_email` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);

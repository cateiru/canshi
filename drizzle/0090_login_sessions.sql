CREATE TABLE `login_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`user_agent` text,
	`session_token_hash` text NOT NULL,
	`session_expires_at` integer NOT NULL,
	`refresh_token_hash` text NOT NULL,
	`refresh_expires_at` integer NOT NULL,
	`previous_refresh_token_hash` text,
	`refresh_salt` text,
	`refreshed_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `login_sessions_session_token_hash_unique` ON `login_sessions` (`session_token_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `login_sessions_refresh_token_hash_unique` ON `login_sessions` (`refresh_token_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `login_sessions_previous_refresh_token_hash_unique` ON `login_sessions` (`previous_refresh_token_hash`);--> statement-breakpoint
CREATE INDEX `login_sessions_user_id_idx` ON `login_sessions` (`user_id`);
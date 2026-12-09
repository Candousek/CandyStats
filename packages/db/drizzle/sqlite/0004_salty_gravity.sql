CREATE TABLE `guild_blocklist` (
	`guild_id` text PRIMARY KEY NOT NULL,
	`reason` text,
	`blocked_by` text NOT NULL,
	`blocked_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `guilds` ADD `bot_present` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `guilds` ADD `leave_requested_at` integer;
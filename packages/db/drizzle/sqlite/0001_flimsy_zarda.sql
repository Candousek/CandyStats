CREATE TABLE `guild_invites` (
	`guild_id` text NOT NULL,
	`code` text NOT NULL,
	`inviter_id` text,
	`channel_id` text,
	`uses` integer DEFAULT 0 NOT NULL,
	`max_uses` integer DEFAULT 0 NOT NULL,
	`temporary` integer DEFAULT 0 NOT NULL,
	`deleted` integer DEFAULT 0 NOT NULL,
	`created_at` integer,
	`expires_at` integer,
	`last_used_at` integer,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`guild_id`, `code`),
	FOREIGN KEY (`guild_id`) REFERENCES `guilds`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`inviter_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `guild_invites_uses_idx` ON `guild_invites` (`guild_id`,`uses`);--> statement-breakpoint
CREATE INDEX `guild_invites_inviter_idx` ON `guild_invites` (`guild_id`,`inviter_id`);--> statement-breakpoint
CREATE TABLE `invite_joins` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`guild_id` text NOT NULL,
	`user_id` text NOT NULL,
	`invite_code` text NOT NULL,
	`inviter_id` text,
	`joined_at` integer NOT NULL,
	`day_bucket` text NOT NULL,
	FOREIGN KEY (`guild_id`) REFERENCES `guilds`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`inviter_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `invite_joins_guild_day_idx` ON `invite_joins` (`guild_id`,`day_bucket`);--> statement-breakpoint
CREATE INDEX `invite_joins_code_idx` ON `invite_joins` (`guild_id`,`invite_code`);--> statement-breakpoint
CREATE INDEX `invite_joins_inviter_idx` ON `invite_joins` (`guild_id`,`inviter_id`);
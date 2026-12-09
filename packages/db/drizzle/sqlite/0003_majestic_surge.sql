CREATE TABLE `daily_emoji_reactions` (
	`guild_id` text NOT NULL,
	`user_id` text NOT NULL,
	`channel_id` text NOT NULL,
	`day_bucket` text NOT NULL,
	`emoji_key` text NOT NULL,
	`emoji_name` text NOT NULL,
	`emoji_id` text,
	`animated` integer DEFAULT 0 NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`guild_id`, `user_id`, `channel_id`, `day_bucket`, `emoji_key`),
	FOREIGN KEY (`guild_id`) REFERENCES `guilds`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `daily_emoji_guild_day_idx` ON `daily_emoji_reactions` (`guild_id`,`day_bucket`);--> statement-breakpoint
CREATE INDEX `daily_emoji_user_day_idx` ON `daily_emoji_reactions` (`guild_id`,`user_id`,`day_bucket`);--> statement-breakpoint
CREATE INDEX `daily_emoji_channel_day_idx` ON `daily_emoji_reactions` (`guild_id`,`channel_id`,`day_bucket`);--> statement-breakpoint
CREATE TABLE `monthly_emoji_reactions` (
	`guild_id` text NOT NULL,
	`month_bucket` text NOT NULL,
	`emoji_key` text NOT NULL,
	`emoji_name` text NOT NULL,
	`emoji_id` text,
	`animated` integer DEFAULT 0 NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`guild_id`, `month_bucket`, `emoji_key`),
	FOREIGN KEY (`guild_id`) REFERENCES `guilds`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `monthly_emoji_guild_idx` ON `monthly_emoji_reactions` (`guild_id`,`month_bucket`);
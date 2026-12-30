ALTER TABLE `orders` ADD `cups` integer;--> statement-breakpoint
ALTER TABLE `orders` ADD `discount` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `method` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `avatar` text DEFAULT 'lychee' NOT NULL;--> statement-breakpoint
ALTER TABLE `profiles` ADD `favorites` text DEFAULT '[]' NOT NULL;
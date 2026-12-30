CREATE TABLE `menu` (
	`id` text PRIMARY KEY NOT NULL,
	`price` integer NOT NULL,
	`available` integer NOT NULL,
	`revision` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `orders` ADD `stage` integer;--> statement-breakpoint
CREATE INDEX `order_queue` ON `orders` (`created`,`id`);
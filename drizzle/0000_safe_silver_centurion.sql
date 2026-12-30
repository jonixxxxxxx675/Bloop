CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`request` text NOT NULL,
	`created` integer NOT NULL,
	`total` integer NOT NULL,
	`items` text NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `profiles`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `order_once` ON `orders` (`owner`,`request`);--> statement-breakpoint
CREATE INDEX `order_history` ON `orders` (`owner`,`created`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`owner` text PRIMARY KEY NOT NULL,
	`alias` text NOT NULL,
	`created` integer NOT NULL
);

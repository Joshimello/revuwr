CREATE TABLE `guest_links` (
	`id` text PRIMARY KEY NOT NULL,
	`event` text NOT NULL,
	`email` text NOT NULL,
	`details` text,
	`expires` integer NOT NULL,
	FOREIGN KEY (`event`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `guest_links_event` ON `guest_links` (`event`);--> statement-breakpoint
CREATE INDEX `guest_links_expires` ON `guest_links` (`expires`);--> statement-breakpoint
DROP INDEX `users_email`;--> statement-breakpoint
ALTER TABLE `users` ADD `guestEvent` text REFERENCES events(id) ON DELETE cascade;--> statement-breakpoint
ALTER TABLE `users` ADD `guestUnit` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `guestCourse` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `users_guest_email` ON `users` (`guestEvent`,lower("email")) WHERE "users"."guestEvent" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX `users_email` ON `users` (lower("email")) WHERE "users"."email" != '' and "users"."guestEvent" is null;--> statement-breakpoint
ALTER TABLE `events` ADD `allowGuests` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `events` ADD `guestTitle` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `events` ADD `guestDescription` text DEFAULT '' NOT NULL;
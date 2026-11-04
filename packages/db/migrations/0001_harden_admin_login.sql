CREATE TABLE `admin_login_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`attempts` integer NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `admin_login_limits_expires` ON `admin_login_limits` (`expires`);--> statement-breakpoint
ALTER TABLE `users` DROP COLUMN `passwordHash`;
--> statement-breakpoint
DELETE FROM `sessions` WHERE `kind` = 'applicant';

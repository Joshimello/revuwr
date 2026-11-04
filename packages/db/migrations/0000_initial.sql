CREATE TABLE `admins` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`passwordHash` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admins_email_unique` ON `admins` (`email`);--> statement-breakpoint
CREATE TABLE `answers` (
	`id` text PRIMARY KEY NOT NULL,
	`application` text NOT NULL,
	`question` text NOT NULL,
	`response` text,
	`status` text DEFAULT '' NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`valid` integer DEFAULT false NOT NULL,
	`created` text NOT NULL,
	`updated` text NOT NULL,
	FOREIGN KEY (`application`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`question`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `answers_application_question` ON `answers` (`application`,`question`);--> statement-breakpoint
CREATE INDEX `answers_question` ON `answers` (`question`);--> statement-breakpoint
CREATE TABLE `applications` (
	`id` text PRIMARY KEY NOT NULL,
	`event` text NOT NULL,
	`serial` real DEFAULT 0 NOT NULL,
	`status` text DEFAULT '' NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`responder` text NOT NULL,
	`adminNote` text DEFAULT '' NOT NULL,
	`adminColor` text DEFAULT '' NOT NULL,
	`submissionTime` text DEFAULT '' NOT NULL,
	`created` text NOT NULL,
	`updated` text NOT NULL,
	FOREIGN KEY (`event`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`responder`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `applications_event_owner` ON `applications` (`event`,`responder`);--> statement-breakpoint
CREATE INDEX `applications_owner` ON `applications` (`responder`);--> statement-breakpoint
CREATE TABLE `colleges` (
	`id` text PRIMARY KEY NOT NULL,
	`en` text DEFAULT '' NOT NULL,
	`zh` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `event_questions` (
	`parent` text NOT NULL,
	`child` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`parent`, `child`),
	FOREIGN KEY (`parent`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`child`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `event_questions_child` ON `event_questions` (`child`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`targetAudience` text DEFAULT 'all' NOT NULL,
	`moreInfo` text DEFAULT '' NOT NULL,
	`startDate` text DEFAULT '' NOT NULL,
	`endDate` text DEFAULT '' NOT NULL,
	`beforeStartDate` text DEFAULT 'disallow' NOT NULL,
	`afterStartDate` text DEFAULT 'disallow' NOT NULL,
	`responseLimit` real DEFAULT 0 NOT NULL,
	`responsePrefix` text DEFAULT '' NOT NULL,
	`approvedCount` real DEFAULT 0 NOT NULL,
	`terms` text,
	`canWithdraw` integer DEFAULT false NOT NULL,
	`created` text NOT NULL,
	`updated` text NOT NULL,
	`image` text DEFAULT '' NOT NULL,
	`reprQuestion` text,
	FOREIGN KEY (`reprQuestion`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `file_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text,
	`application` text,
	`review` text,
	`event` text,
	`kind` text NOT NULL,
	`created` text NOT NULL,
	`updated` text NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`application`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`review`) REFERENCES `reviews`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`event`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`application` text NOT NULL,
	`target` text NOT NULL,
	`message` text DEFAULT '' NOT NULL,
	`link` text DEFAULT '' NOT NULL,
	`created` text NOT NULL,
	`updated` text NOT NULL,
	FOREIGN KEY (`application`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `notifications_target` ON `notifications` (`target`);--> statement-breakpoint
CREATE TABLE `question_conditions` (
	`parent` text NOT NULL,
	`child` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`parent`, `child`),
	FOREIGN KEY (`parent`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`child`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `question_conditions_child` ON `question_conditions` (`child`);--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text DEFAULT '' NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`required` integer DEFAULT false NOT NULL,
	`options` text,
	`page` real DEFAULT 0 NOT NULL,
	`count` real DEFAULT 0 NOT NULL,
	`conditionanswer` text,
	`conditional` integer DEFAULT false NOT NULL,
	`created` text NOT NULL,
	`updated` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `review_applications` (
	`parent` text NOT NULL,
	`child` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`parent`, `child`),
	FOREIGN KEY (`parent`) REFERENCES `reviews`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`child`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `review_applications_child` ON `review_applications` (`child`);--> statement-breakpoint
CREATE TABLE `review_questions` (
	`parent` text NOT NULL,
	`child` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`parent`, `child`),
	FOREIGN KEY (`parent`) REFERENCES `reviews`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`child`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `review_questions_child` ON `review_questions` (`child`);--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`shareResponder` integer DEFAULT false NOT NULL,
	`reviewerEmail` text DEFAULT '' NOT NULL,
	`endDate` text DEFAULT '' NOT NULL,
	`review` text,
	`status` text DEFAULT '' NOT NULL,
	`created` text NOT NULL,
	`updated` text NOT NULL,
	`accessToken` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reviews_accessToken_unique` ON `reviews` (`accessToken`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`subject` text NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sessions_subject` ON `sessions` (`kind`,`subject`);--> statement-breakpoint
CREATE INDEX `sessions_expires` ON `sessions` (`expires`);--> statement-breakpoint
CREATE TABLE `stored_files` (
	`id` text PRIMARY KEY NOT NULL,
	`group` text NOT NULL,
	`name` text NOT NULL,
	`contentType` text NOT NULL,
	`size` integer NOT NULL,
	`shareToken` text,
	FOREIGN KEY (`group`) REFERENCES `file_groups`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stored_files_shareToken_unique` ON `stored_files` (`shareToken`);--> statement-breakpoint
CREATE INDEX `stored_files_group` ON `stored_files` (`group`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`emailVisibility` integer DEFAULT false NOT NULL,
	`verified` integer DEFAULT false NOT NULL,
	`username` text DEFAULT '' NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`nameEn` text DEFAULT '' NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`occupation` text DEFAULT 'student' NOT NULL,
	`department` text DEFAULT '' NOT NULL,
	`dept` text DEFAULT '' NOT NULL,
	`year` text DEFAULT '' NOT NULL,
	`init` integer DEFAULT false NOT NULL,
	`language` text DEFAULT 'en' NOT NULL,
	`disableNotify` integer DEFAULT false NOT NULL,
	`country` text DEFAULT '' NOT NULL,
	`birthday` text DEFAULT '' NOT NULL,
	`created` text NOT NULL,
	`updated` text NOT NULL,
	`avatar` text DEFAULT '' NOT NULL,
	`passwordHash` text,
	`nthuId` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_nthuId_unique` ON `users` (`nthuId`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_username` ON `users` (lower("username"));--> statement-breakpoint
CREATE UNIQUE INDEX `users_email` ON `users` (lower("email")) WHERE "users"."email" != '';
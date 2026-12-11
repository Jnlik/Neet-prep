CREATE TABLE `attempts` (
	`id` varchar(36) NOT NULL,
	`testId` int NOT NULL,
	`versionId` int NOT NULL,
	`userId` int,
	`guestSessionId` int,
	`startedAt` datetime NOT NULL,
	`deadlineAt` datetime NOT NULL,
	`submittedAt` datetime,
	`status` enum('in_progress','submitted','auto_submitted') NOT NULL DEFAULT 'in_progress',
	`score` int,
	`correctCount` int,
	`incorrectCount` int,
	`unansweredCount` int,
	`maxScore` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `attempts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `guestSessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tokenHash` varchar(64) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`expiresAt` datetime NOT NULL,
	CONSTRAINT `guestSessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `guestSessions_tokenHash_unique` UNIQUE(`tokenHash`)
);
--> statement-breakpoint
CREATE TABLE `passwordResetTokens` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`tokenHash` varchar(64) NOT NULL,
	`expiresAt` datetime NOT NULL,
	`usedAt` datetime,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `passwordResetTokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `passwordResetTokens_tokenHash_unique` UNIQUE(`tokenHash`)
);
--> statement-breakpoint
CREATE TABLE `questions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`versionId` int NOT NULL,
	`externalId` varchar(100) NOT NULL,
	`sortOrder` int NOT NULL,
	`question` text NOT NULL,
	`options` json NOT NULL,
	`correctAnswer` enum('A','B','C','D') NOT NULL,
	`subject` varchar(100) NOT NULL,
	`topic` varchar(160),
	`explanation` text,
	`imageUrl` varchar(2048),
	CONSTRAINT `questions_id` PRIMARY KEY(`id`),
	CONSTRAINT `version_question_external_id` UNIQUE(`versionId`,`externalId`)
);
--> statement-breakpoint
CREATE TABLE `responses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`attemptId` varchar(36) NOT NULL,
	`questionId` int NOT NULL,
	`selectedAnswer` enum('A','B','C','D'),
	`markedForReview` boolean NOT NULL DEFAULT false,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `responses_id` PRIMARY KEY(`id`),
	CONSTRAINT `response_attempt_question_unique` UNIQUE(`attemptId`,`questionId`)
);
--> statement-breakpoint
CREATE TABLE `testVersions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`testId` int NOT NULL,
	`versionNumber` int NOT NULL,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `testVersions_id` PRIMARY KEY(`id`),
	CONSTRAINT `test_version_unique` UNIQUE(`testId`,`versionNumber`)
);
--> statement-breakpoint
CREATE TABLE `tests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(240) NOT NULL,
	`description` text,
	`category` varchar(80) NOT NULL DEFAULT 'NEET Mock Test',
	`durationMinutes` int NOT NULL,
	`correctMarks` int NOT NULL DEFAULT 4,
	`incorrectMarks` int NOT NULL DEFAULT -1,
	`unansweredMarks` int NOT NULL DEFAULT 0,
	`status` enum('draft','published','archived') NOT NULL DEFAULT 'draft',
	`currentVersionId` int,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `tests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `attempts_user_created_idx` ON `attempts` (`userId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `attempts_test_idx` ON `attempts` (`testId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `attempts_guest_idx` ON `attempts` (`guestSessionId`);--> statement-breakpoint
CREATE INDEX `password_reset_user_idx` ON `passwordResetTokens` (`userId`);--> statement-breakpoint
CREATE INDEX `questions_version_order_idx` ON `questions` (`versionId`,`sortOrder`);--> statement-breakpoint
CREATE INDEX `response_attempt_idx` ON `responses` (`attemptId`);--> statement-breakpoint
CREATE INDEX `test_version_test_idx` ON `testVersions` (`testId`);--> statement-breakpoint
CREATE INDEX `tests_status_idx` ON `tests` (`status`);
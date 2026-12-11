CREATE TABLE `adminBootstrap` (
	`id` int NOT NULL,
	`consumedBy` int NOT NULL,
	`consumedAt` datetime NOT NULL,
	CONSTRAINT `adminBootstrap_id` PRIMARY KEY(`id`),
	CONSTRAINT `adminBootstrap_consumedBy_unique` UNIQUE(`consumedBy`)
);
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `role` enum('user','student','admin') NOT NULL DEFAULT 'student';
--> statement-breakpoint
UPDATE `users` SET `role` = 'student' WHERE `role` = 'user';
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `role` enum('student','admin') NOT NULL DEFAULT 'student';

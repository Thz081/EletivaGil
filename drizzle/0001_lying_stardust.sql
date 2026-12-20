CREATE TABLE `classrooms` (
	`id` int AUTO_INCREMENT NOT NULL,
	`number` int NOT NULL,
	`year` tinyint NOT NULL,
	`track` enum('ADM','DS') NOT NULL,
	`section` varchar(4) NOT NULL,
	`name` varchar(64) NOT NULL,
	`color` varchar(32) NOT NULL,
	`colorHex` varchar(16) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `classrooms_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `electives` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(128) NOT NULL,
	`teacherName` varchar(128) NOT NULL,
	`description` text,
	`year` tinyint NOT NULL,
	`maxStudents` int NOT NULL DEFAULT 45,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `electives_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `enrollments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`studentId` int NOT NULL,
	`electiveId` int NOT NULL,
	`enrolledAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `enrollments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `studentSessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`studentId` int NOT NULL,
	`token` varchar(256) NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `studentSessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `studentSessions_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `students` (
	`id` int AUTO_INCREMENT NOT NULL,
	`matricula` varchar(20) NOT NULL,
	`name` varchar(128) NOT NULL,
	`birthDate` date NOT NULL,
	`classroomId` int NOT NULL,
	`isAdmin` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `students_id` PRIMARY KEY(`id`),
	CONSTRAINT `students_matricula_unique` UNIQUE(`matricula`)
);

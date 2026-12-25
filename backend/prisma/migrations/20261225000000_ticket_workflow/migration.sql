CREATE TABLE `ticket_messages` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `ticket_id` INTEGER NOT NULL,
  `author_id` INTEGER NOT NULL,
  `body` TEXT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `ticket_messages_ticket_id_created_at_id_idx`(`ticket_id`, `created_at`, `id`),
  PRIMARY KEY (`id`),
  CONSTRAINT `ticket_messages_ticket_id_fkey` FOREIGN KEY (`ticket_id`) REFERENCES `tickets`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ticket_messages_author_id_fkey` FOREIGN KEY (`author_id`) REFERENCES `accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `ticket_events` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `ticket_id` INTEGER NOT NULL,
  `actor_id` INTEGER NOT NULL,
  `kind` VARCHAR(40) NOT NULL,
  `old_status` VARCHAR(30) NULL,
  `new_status` VARCHAR(30) NULL,
  `old_department_id` INTEGER NULL,
  `new_department_id` INTEGER NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `ticket_events_ticket_id_created_at_id_idx`(`ticket_id`, `created_at`, `id`),
  PRIMARY KEY (`id`),
  CONSTRAINT `ticket_events_ticket_id_fkey` FOREIGN KEY (`ticket_id`) REFERENCES `tickets`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `ticket_events_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `tickets`
  ADD COLUMN `priority` ENUM('NORMAL','HIGH','LOW') NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN `attachment_name` VARCHAR(150) NULL,
  ADD COLUMN `attachment_type` VARCHAR(40) NULL,
  ADD COLUMN `attachment_data` MEDIUMBLOB NULL;

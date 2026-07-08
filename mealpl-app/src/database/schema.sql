-- =====================================================
-- SQL скрипт для создания всех таблиц БД mealpl
-- Запустите этот скрипт в phpMyAdmin или через MySQL CLI
-- =====================================================

CREATE TABLE IF NOT EXISTS `purchased_products` (
  `id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `quantity` decimal(10,2) NOT NULL DEFAULT 0.00,
  `unit` varchar(20) NOT NULL DEFAULT 'шт',
  `purchase_date` date NOT NULL,
  `cost` decimal(10,2) NOT NULL DEFAULT 0.00,
  `shelf_life_days` int NOT NULL DEFAULT 7,
  `storage_temp` varchar(50) DEFAULT 'комнатная',
  `category` varchar(50) DEFAULT 'общее',
  PRIMARY KEY (`id`),
  KEY `name` (`name`),
  KEY `purchase_date` (`purchase_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Таблица продуктов в холодильнике/морозилке
CREATE TABLE IF NOT EXISTS `inventory_fridge` (
  `id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `quantity` decimal(10,2) NOT NULL DEFAULT 0.00,
  `unit` varchar(20) NOT NULL DEFAULT 'шт',
  `purchase_date` date NOT NULL,
  `cost` decimal(10,2) NOT NULL DEFAULT 0.00,
  `shelf_life_days` int NOT NULL DEFAULT 7,
  `storage_temp` varchar(50) DEFAULT 'холодильник',
  `category` varchar(50) DEFAULT 'общее',
  PRIMARY KEY (`id`),
  KEY `name` (`name`),
  KEY `quantity` (`quantity`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Таблица продуктов в шкафу (комнатная температура)
CREATE TABLE IF NOT EXISTS `inventory_room` (
  `id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `quantity` decimal(10,2) NOT NULL DEFAULT 0.00,
  `unit` varchar(20) NOT NULL DEFAULT 'шт',
  `purchase_date` date NOT NULL,
  `cost` decimal(10,2) NOT NULL DEFAULT 0.00,
  `shelf_life_days` int NOT NULL DEFAULT 7,
  `storage_temp` varchar(50) DEFAULT 'комнатная',
  `category` varchar(50) DEFAULT 'общее',
  PRIMARY KEY (`id`),
  KEY `name` (`name`),
  KEY `quantity` (`quantity`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `consumption` (
  `id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `quantity` decimal(10,2) NOT NULL DEFAULT 0.00,
  `unit` varchar(20) NOT NULL DEFAULT 'шт',
  `purchase_date` date NOT NULL,
  `cost` decimal(10,2) NOT NULL DEFAULT 0.00,
  `shelf_life_days` int NOT NULL DEFAULT 7,
  `storage_temp` varchar(50) DEFAULT 'комнатная',
  `used_date` date NOT NULL,
  `dish_id` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `name` (`name`),
  KEY `used_date` (`used_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dishes` (
  `id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `persons` int NOT NULL DEFAULT 1,
  `meal_time` varchar(50) NOT NULL DEFAULT 'обед',
  `cook_date` date NOT NULL,
  `total_cost` decimal(10,2) DEFAULT 0.00,
  `status` varchar(20) DEFAULT 'planned',
  `recipe_text` text DEFAULT NULL,
  `ingredients` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `cook_date` (`cook_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `recipes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `dish_id` varchar(50) NOT NULL,
  `ingredient_name` varchar(255) NOT NULL,
  `quantity` decimal(10,2) NOT NULL DEFAULT 0.00,
  `unit` varchar(20) NOT NULL DEFAULT 'шт',
  `notes` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `dish_id` (`dish_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `preferences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `pref_key` varchar(100) NOT NULL,
  `pref_value` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `pref_key` (`pref_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cooked_dishes` (
  `id` varchar(50) NOT NULL,
  `dish_name` varchar(255) NOT NULL,
  `persons` int NOT NULL DEFAULT 1,
  `meal_time` varchar(50) NOT NULL DEFAULT 'обед',
  `cook_date` date NOT NULL,
  `recipe_text` text DEFAULT NULL,
  `total_cost` decimal(10,2) DEFAULT 0.00,
  `ingredients_used` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `cook_date` (`cook_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chat_history` (
  `id` int NOT NULL AUTO_INCREMENT,
  `session_id` varchar(100) NOT NULL,
  `role` varchar(20) NOT NULL DEFAULT 'user',
  `message` text NOT NULL,
  `timestamp` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `session_id` (`session_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `app_users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `username` varchar(100) NOT NULL,
  `password` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Таблица почтовых ящиков для IMAP
CREATE TABLE IF NOT EXISTS `mail_boxes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `email` varchar(255) NOT NULL,
  `imap_server` varchar(255) NOT NULL,
  `port` int NOT NULL DEFAULT 993,
  `tls` tinyint(1) NOT NULL DEFAULT 1,
  `user` varchar(255) NOT NULL,
  `password` varchar(255) NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT 1,
  `last_check` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Таблица обработанных писем
CREATE TABLE IF NOT EXISTS `processed_emails` (
  `id` int NOT NULL AUTO_INCREMENT,
  `mailbox_id` int NOT NULL,
  `uid` int NOT NULL,
  `subject` varchar(500) DEFAULT '',
  `processed_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `mailbox_uid` (`mailbox_id`,`uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Пользователь по умолчанию
-- INSERT IGNORE INTO `app_users` (`username`, `password`) VALUES ('root', 'CHANGE_ME');

-- Значения по умолчанию (заполняются через API)
-- INSERT IGNORE INTO `preferences` (`pref_key`, `pref_value`) VALUES ('deepseek_api_key', 'YOUR_API_KEY');
INSERT IGNORE INTO `preferences` (`pref_key`, `pref_value`) VALUES ('default_persons', '4');
INSERT IGNORE INTO `preferences` (`pref_key`, `pref_value`) VALUES ('dietary_restrictions', '');
INSERT IGNORE INTO `preferences` (`pref_key`, `pref_value`) VALUES ('cuisine_preference', 'любая');

CREATE TABLE `cat_highlight_caches` (
	`cat_id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`app_version` text NOT NULL,
	`expires_at` integer NOT NULL,
	`highlights` text NOT NULL,
	FOREIGN KEY (`cat_id`) REFERENCES `cats`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `cat_revisions` (
	`cat_id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	FOREIGN KEY (`cat_id`) REFERENCES `cats`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
-- ここから下は drizzle-kit が作らないため、手で書いている。猫のハイライトのもとになるものが変わったら、その猫の番号を
-- 増やす。テーブルを作り直すとトリガーは消えるため、同じマイグレーションで作り直すこと（src/db/README.md）
-- 記録の追加・編集・削除。どの記録の書き込みも、同じ batch で履歴を 1 行足す（src/db/recordChangeLog.ts）。
-- CASE … END は、マイグレーションを文に分けるときに BEGIN … END と取り違えられることがあるため使わない
CREATE TRIGGER `cat_revisions_on_record_change_logs_insert` AFTER INSERT ON `record_change_logs`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` = coalesce(
    (SELECT `cat_id` FROM `feeding_records` WHERE NEW.`record_type` = 'feeding_record' AND `id` = NEW.`record_id`),
    (SELECT `cat_id` FROM `poop_records` WHERE NEW.`record_type` = 'poop_record' AND `id` = NEW.`record_id`),
    (SELECT `cat_id` FROM `weight_records` WHERE NEW.`record_type` = 'weight_record' AND `id` = NEW.`record_id`),
    (SELECT `cat_id` FROM `vomit_records` WHERE NEW.`record_type` = 'vomit_record' AND `id` = NEW.`record_id`),
    (SELECT `cat_id` FROM `water_records` WHERE NEW.`record_type` = 'water_record' AND `id` = NEW.`record_id`),
    (SELECT `cat_id` FROM `shampoo_records` WHERE NEW.`record_type` = 'shampoo_record' AND `id` = NEW.`record_id`),
    (SELECT `cat_id` FROM `brushing_records` WHERE NEW.`record_type` = 'brushing_record' AND `id` = NEW.`record_id`),
    (SELECT `cat_id` FROM `cleaning_records` WHERE NEW.`record_type` = 'cleaning_record' AND `id` = NEW.`record_id`),
    (SELECT `cat_id` FROM `symptoms` WHERE NEW.`record_type` = 'symptom' AND `id` = NEW.`record_id`),
    (SELECT `cat_id` FROM `medications` WHERE NEW.`record_type` = 'medication' AND `id` = NEW.`record_id`),
    (SELECT `cat_id` FROM `medication_doses` WHERE NEW.`record_type` = 'medication_dose' AND `id` = NEW.`record_id`),
    (SELECT `cat_id` FROM `hospital_visits` WHERE NEW.`record_type` = 'hospital_visit' AND `id` = NEW.`record_id`),
    (SELECT `cat_id` FROM `memo_records` WHERE NEW.`record_type` = 'memo_record' AND `id` = NEW.`record_id`)
  )
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
-- 支出は家に属し、関連する猫と、病院代をひもづけた通院の猫のハイライトに使う
CREATE TRIGGER `cat_revisions_on_expense_change_logs_insert` AFTER INSERT ON `record_change_logs`
WHEN NEW.`record_type` = 'expense'
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` IN (
    SELECT `cat_id` FROM `expense_record_cats` WHERE `expense_record_id` = NEW.`record_id`
    UNION
    SELECT `cat_id` FROM `hospital_visits` WHERE `id` IN (
      SELECT `hospital_visit_id` FROM `expense_record_hospital_visits` WHERE `expense_record_id` = NEW.`record_id`
    )
  )
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_expense_record_cats_insert` AFTER INSERT ON `expense_record_cats`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` = NEW.`cat_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_expense_record_cats_delete` AFTER DELETE ON `expense_record_cats`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` = OLD.`cat_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_expense_record_hospital_visits_insert` AFTER INSERT ON `expense_record_hospital_visits`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` = (
    SELECT `cat_id` FROM `hospital_visits` WHERE `id` = NEW.`hospital_visit_id`
  )
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_expense_record_hospital_visits_delete` AFTER DELETE ON `expense_record_hospital_visits`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` = (
    SELECT `cat_id` FROM `hospital_visits` WHERE `id` = OLD.`hospital_visit_id`
  )
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
-- 猫のプロフィール
CREATE TRIGGER `cat_revisions_on_cats_update` AFTER UPDATE ON `cats`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` = NEW.`id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
-- 猫ごとの設定
CREATE TRIGGER `cat_revisions_on_cleaning_targets_insert` AFTER INSERT ON `cleaning_targets`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` = NEW.`cat_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_cleaning_targets_update` AFTER UPDATE ON `cleaning_targets`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` = NEW.`cat_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_cleaning_targets_delete` AFTER DELETE ON `cleaning_targets`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` = OLD.`cat_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_notification_settings_insert` AFTER INSERT ON `notification_settings`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` = NEW.`cat_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_notification_settings_update` AFTER UPDATE ON `notification_settings`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` = NEW.`cat_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_notification_settings_delete` AFTER DELETE ON `notification_settings`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `id` = OLD.`cat_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
-- 家の設定・ごはん商品・ラベル・メンバー。家のすべての猫のハイライトに使う
CREATE TRIGGER `cat_revisions_on_feeding_schedules_insert` AFTER INSERT ON `feeding_schedules`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `household_id` = NEW.`household_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_feeding_schedules_update` AFTER UPDATE ON `feeding_schedules`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `household_id` = NEW.`household_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_feeding_schedules_delete` AFTER DELETE ON `feeding_schedules`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `household_id` = OLD.`household_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_food_products_update` AFTER UPDATE ON `food_products`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `household_id` = NEW.`household_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_memo_labels_update` AFTER UPDATE ON `memo_labels`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `household_id` = NEW.`household_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_memo_labels_delete` AFTER DELETE ON `memo_labels`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `household_id` = OLD.`household_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_household_members_insert` AFTER INSERT ON `household_members`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `household_id` = NEW.`household_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;
--> statement-breakpoint
CREATE TRIGGER `cat_revisions_on_household_members_delete` AFTER DELETE ON `household_members`
BEGIN
  INSERT INTO `cat_revisions` (`cat_id`, `revision`)
  SELECT `id`, 1 FROM `cats` WHERE `household_id` = OLD.`household_id`
  ON CONFLICT (`cat_id`) DO UPDATE SET `revision` = `revision` + 1;
END;

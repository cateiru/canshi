-- 外部接続（AI との接続・API トークン）の読み取りの範囲を、外したもの（拒否）から許可したものへ切り替える（#702）。
-- 既存の接続・トークンは、適用した時点で読み取れている家・猫・記録の種類を、そのまま許可したものとして移す。
-- 後から作った家・登録した猫は、ここでは移さず、許可し直すまで読み取れない。
-- 範囲の行が無い AI との接続（範囲の選択を追加する前に同意したもの）は、何も許可していないものとして扱う。
--
-- 外したものの列（excluded_*）は、前のバージョンが読み書きするため残す。新しいバージョンは readable_* を読むため、
-- マージ（デプロイ）より前に必ず適用すること。適用してからデプロイが済むまでに前のバージョンで変えた範囲は移らない。
-- 記録の種類の一覧は `src/features/external-access/domain/permissionRules.ts` の `PERMISSION_RECORD_TYPES`
ALTER TABLE `api_tokens` ADD `readable_household_ids` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `api_tokens` ADD `readable_cat_ids` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `api_tokens` ADD `readable_record_types` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `mcp_permissions` ADD `readable_household_ids` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `mcp_permissions` ADD `readable_cat_ids` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `mcp_permissions` ADD `readable_record_types` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
-- mcp_permissions: 読み取りを許可する家は、ユーザーが所属する家のうち外していないもの
UPDATE `mcp_permissions` SET `readable_household_ids` = (
	SELECT json_group_array(`household_members`.`household_id`)
	FROM `household_members`
	WHERE `household_members`.`user_id` = `mcp_permissions`.`user_id`
		AND `household_members`.`household_id` NOT IN (
			SELECT `value` FROM json_each(`mcp_permissions`.`excluded_household_ids`)
		)
);--> statement-breakpoint
-- mcp_permissions: 読み取りを許可する猫は、許可した家の猫のうち外していないもの
UPDATE `mcp_permissions` SET `readable_cat_ids` = (
	SELECT json_group_array(`cats`.`id`)
	FROM `cats`
	WHERE `cats`.`household_id` IN (
			SELECT `value` FROM json_each(`mcp_permissions`.`readable_household_ids`)
		)
		AND `cats`.`id` NOT IN (
			SELECT `value` FROM json_each(`mcp_permissions`.`excluded_cat_ids`)
		)
);--> statement-breakpoint
-- mcp_permissions: 許可した猫ごとに、記録の種類のうち外していないもの
UPDATE `mcp_permissions` SET `readable_record_types` = (
	SELECT json_group_object(`cat`.`value`, json((
		SELECT json_group_array(`type`.`value`)
		FROM json_each('["feeding","poop","weight","vomit","water","shampoo","brushing","cleaning","symptom","medicationDose","hospitalVisit","expense","memo"]') AS `type`
		WHERE `type`.`value` NOT IN (
			SELECT `excluded`.`value`
			FROM json_each(`mcp_permissions`.`excluded_record_types`, '$."' || `cat`.`value` || '"') AS `excluded`
		)
	)))
	FROM json_each(`mcp_permissions`.`readable_cat_ids`) AS `cat`
);--> statement-breakpoint
-- api_tokens: 読み取りを許可する家は、ユーザーが所属する家のうち外していないもの
UPDATE `api_tokens` SET `readable_household_ids` = (
	SELECT json_group_array(`household_members`.`household_id`)
	FROM `household_members`
	WHERE `household_members`.`user_id` = `api_tokens`.`user_id`
		AND `household_members`.`household_id` NOT IN (
			SELECT `value` FROM json_each(`api_tokens`.`excluded_household_ids`)
		)
);--> statement-breakpoint
-- api_tokens: 読み取りを許可する猫は、許可した家の猫のうち外していないもの
UPDATE `api_tokens` SET `readable_cat_ids` = (
	SELECT json_group_array(`cats`.`id`)
	FROM `cats`
	WHERE `cats`.`household_id` IN (
			SELECT `value` FROM json_each(`api_tokens`.`readable_household_ids`)
		)
		AND `cats`.`id` NOT IN (
			SELECT `value` FROM json_each(`api_tokens`.`excluded_cat_ids`)
		)
);--> statement-breakpoint
-- api_tokens: 許可した猫ごとに、記録の種類のうち外していないもの
UPDATE `api_tokens` SET `readable_record_types` = (
	SELECT json_group_object(`cat`.`value`, json((
		SELECT json_group_array(`type`.`value`)
		FROM json_each('["feeding","poop","weight","vomit","water","shampoo","brushing","cleaning","symptom","medicationDose","hospitalVisit","expense","memo"]') AS `type`
		WHERE `type`.`value` NOT IN (
			SELECT `excluded`.`value`
			FROM json_each(`api_tokens`.`excluded_record_types`, '$."' || `cat`.`value` || '"') AS `excluded`
		)
	)))
	FROM json_each(`api_tokens`.`readable_cat_ids`) AS `cat`
);

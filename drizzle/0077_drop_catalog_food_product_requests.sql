-- 共通のごはん商品のリクエスト（#355）を、お問い合わせにまとめた（#805）ため、リクエストのテーブルと
-- 完了の通知（catalog_request_completed）を削除する。未完了のリクエストもそのまま削除する。
-- 新しいコードはこのテーブルと通知の種類を使わないため、マージしてデプロイが済んでから適用する
-- （先に適用すると、古いメインアプリ・管理画面のリクエストの一覧と完了が失敗する）。
-- push_deliveries は notifications を ON DELETE CASCADE で参照するが、外部キーの強制に頼らず先に消す
DELETE FROM `push_deliveries` WHERE `notification_id` IN (
	SELECT `id` FROM `notifications` WHERE `kind` = 'catalog_request_completed'
);--> statement-breakpoint
DELETE FROM `notifications` WHERE `kind` = 'catalog_request_completed';--> statement-breakpoint
DELETE FROM `notification_settings` WHERE `kind` = 'catalog_request_completed';--> statement-breakpoint
DROP TABLE `catalog_food_product_requests`;

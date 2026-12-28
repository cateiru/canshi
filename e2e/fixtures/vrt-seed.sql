-- ビジュアルリグレッションテスト (Chromatic) 用の固定フィクスチャデータ。
-- `pnpm db:migrate:local` 直後のローカル D1、および VRT のワークフローの vrt・vrt-admin ジョブに適用する
-- (.github/workflows/vrt.yml 参照)。
--
-- 猫は4匹だけ用意する。
-- - vrt-cat-empty     : どの記録も一切登録しない（各記録一覧の「何もないケース」用）
-- - vrt-cat-populated : 各記録種別を1件ずつ登録する（「データがあるケース」用）。
--   掃除記録・服薬予定はネストした一覧ページの「データがある/何もない」の両方を
--   このデータだけで再現するため、対象/服薬予定をそれぞれ2件（1件は記録なし）にする。
--   メモは日付ありと日付なしの両方のカードを撮るため2件にする。
-- - vrt-cat-busy      : 同じ日に5種類の記録を登録する（タイムラインのカレンダーで
--   1日のアイコンが表示上限を超えて「+1」になるケース用）。vrt-cat-populated の
--   「各記録種別を1件ずつ」を崩さないよう別の猫にしている。猫一覧で末尾に並ぶよう
--   created_at は他の2匹より前にする。
--   あわせて、水の記録を 51 件登録する（記録一覧のページング用。1 ページ 50 件のため 2 ページになる）。
-- - vrt-cat-approximate : あいまいモードのごはん記録だけを登録する（ごはん記録一覧・
--   タイムラインのあいまいモード表示用）。vrt-cat-populated の「各記録種別を1件ずつ」を
--   崩さないよう別の猫にしている。猫一覧で vrt-cat-busy のさらに後ろに並ぶよう
--   created_at は他の3匹より前にする。
--   あわせて、ごはん記録一覧の日付の見出し（きょう・きのう・それより前の日付）を撮るため、
--   きょうときのうの記録も登録する。
--
-- ごはんプリセットは厳格モード・あいまいモードを1件ずつ登録する（プリセット一覧と、
-- 記録フォームのプリセット選択ボタンの表示用）。
--
-- 日時はすべて実行日時に依存しない固定値 (2024-06) にする。VRT の対象ページは
-- 「今日」からの相対計算をしないもの（占める割合の大半）に限定しているため、
-- 固定値であればスナップショットは実行日に関わらず安定する
-- (e2e/app/vrt.spec.ts のコメントで対象外にしているページを参照)。
-- vrt-cat-approximate のきょう・きのうの記録だけは、シードを流した日（日本時間）から求める。
-- 見出しに日付が出ず、時刻も固定のため、流した日のうちに撮れば同じ見た目になる。

-- 猫はすべて VRT 用の家に所属させる。`/login` の開発用ログインで VRT ユーザーとして
-- ログインできるよう、e2e/app/auth.setup.ts がログインに使うメールアドレス（e2e@example.com）を
-- email にする
INSERT INTO users (id, name, role, email, created_at, updated_at)
VALUES ('vrt-user', 'VRTユーザー', 'admin', 'e2e@example.com',
  strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

INSERT INTO households (id, name, created_at, updated_at)
VALUES ('vrt-household', 'VRTの家',
  strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

INSERT INTO household_members (household_id, user_id, role, created_at)
VALUES ('vrt-household', 'vrt-user', 'owner', strftime('%s', '2024-06-01 00:00:00'));

-- 家への招待（招待ページ・家の詳細設定の招待一覧用）。トークンはハッシュだけを保存するため、
-- 招待ページは固定のトークン（e2e/app/vrt.spec.ts の VRT_INVITATION_TOKENS）を SHA-256 にした
-- 値で引けるようにする。有効期限は実行日に関わらず期限内になるよう遠い未来にする
-- - vrt-invitation-member : VRTの家への招待。VRT ユーザーはすでにメンバーのため
--   「すでにメンバーです」の表示になる。家の詳細設定の「まだ使われていない招待」にも並ぶ
-- - vrt-invitation-valid  : VRT ユーザーが所属していない別の家への招待（「参加する」の表示用）。
--   招待した人は VRT ユーザーとは別のユーザーにする
INSERT INTO users (id, name, role, created_at, updated_at)
VALUES ('vrt-inviter', 'VRT招待者', 'member',
  strftime('%s', '2024-06-02 00:00:00'), strftime('%s', '2024-06-02 00:00:00'));

INSERT INTO households (id, name, created_at, updated_at)
VALUES ('vrt-invite-household', 'VRT招待元の家',
  strftime('%s', '2024-06-02 00:00:00'), strftime('%s', '2024-06-02 00:00:00'));

INSERT INTO household_members (household_id, user_id, role, created_at)
VALUES ('vrt-invite-household', 'vrt-inviter', 'owner', strftime('%s', '2024-06-02 00:00:00'));

-- VRT招待者のログインセッション（管理画面の VRT（e2e/admin/users.spec.ts）で、ユーザー一覧に
-- 有効なセッションの数を、ユーザーの詳細にログイン中の端末と「すべての端末からログアウト」の
-- ボタンを表示する用）。メインアプリの VRT でも、別の端末のログアウト確認の撮影に使う。
-- 期限は実行日に関わらず期限内になるよう遠い未来にする
INSERT INTO sessions (token_hash, id, user_id, user_agent, expires_at, created_at)
VALUES ('vrt-inviter-session-token-hash', 'vrt-inviter-session', 'vrt-inviter',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  strftime('%s', '2099-12-31 00:00:00'), strftime('%s', '2024-06-02 00:00:00'));

INSERT INTO household_invitations (id, household_id, token_hash, created_by_user_id, expires_at, created_at)
VALUES
  ('vrt-invitation-member', 'vrt-household',
    'bf7adb758fd19575bbe4a26e6c7150f68255cb640bfb4bc8b5002c4632bec702', 'vrt-user',
    strftime('%s', '2099-12-31 00:00:00'), strftime('%s', '2024-06-01 00:00:00')),
  ('vrt-invitation-valid', 'vrt-invite-household',
    'd50cba6528a3c95064f916588f74e203d382b13fb8392e0825ded3a1c03f0a11', 'vrt-inviter',
    strftime('%s', '2099-12-31 00:00:00'), strftime('%s', '2024-06-02 00:00:00'));

-- 家のごはんの時間。通知を有効にすると、撮影する時刻によって通知センターなどの見た目が
-- 変わってしまうため、どちらの通知も無効にしておく
INSERT INTO feeding_schedules (id, household_id, time, notify_at_time, remind_if_not_recorded, created_at, updated_at)
VALUES
  ('vrt-feeding-morning', 'vrt-household', '07:00', 0, 0,
    strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00')),
  ('vrt-feeding-evening', 'vrt-household', '19:00', 0, 0,
    strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

-- 家の記録の出力（記録の出力ページの VRT 用）。完了したものと、大きすぎて失敗したものを並べる。
-- zip は R2 に置かないため、ダウンロードはできない（見た目だけ）
INSERT INTO record_exports (id, household_id, requested_by_user_id, record_types, include_media, status, failure_reason, object_key, size_bytes, created_at, finished_at)
VALUES
  ('vrt-record-export-completed', 'vrt-household', 'vrt-user',
    '["feeding","poop","weight","memo"]', 1, 'completed', NULL,
    'record_exports/vrt-record-export-completed.zip', 31540,
    strftime('%s', '2024-06-10 03:00:00'), strftime('%s', '2024-06-10 03:01:00')),
  ('vrt-record-export-failed', 'vrt-household', 'vrt-user',
    '["feeding","poop","weight","vomit","water","shampoo","brushing","cleaning","symptom","medication","hospitalVisit","expense","memo"]',
    1, 'failed', 'too_large', NULL, NULL,
    strftime('%s', '2024-06-09 03:00:00'), strftime('%s', '2024-06-09 03:05:00'));

INSERT INTO cats (id, name, sex, birth_date, breed, adopted_at, created_at, updated_at)
VALUES ('vrt-cat-empty', 'VRT空猫', 'unknown', NULL, NULL, NULL,
  strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

INSERT INTO cats (id, name, sex, birth_date, breed, adopted_at, created_at, updated_at)
VALUES ('vrt-cat-populated', 'VRTテスト猫', 'female', '2015-04-01', '雑種', '2015-06-01',
  strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

-- 猫のページのアイコンの猫を毛色で塗った見た目を撮るため、毛色を入れておく
INSERT INTO cats (id, name, sex, birth_date, breed, adopted_at, coat_color, created_at, updated_at)
VALUES ('vrt-cat-busy', 'VRT記録多数猫', 'unknown', NULL, NULL, NULL, 'brown',
  strftime('%s', '2024-05-31 00:00:00'), strftime('%s', '2024-05-31 00:00:00'));

-- 共通のごはん商品（管理画面から登録し、ごはん商品の登録時に検索して家に追加する）。
-- vrt-catalog-1 は VRT の家に追加済み（vrt-food-1 の追加元）、vrt-catalog-2 は未追加で、
-- 検索結果の「追加済み」と「追加する」の両方を再現する。vrt-catalog-2 は内容量の候補を 2 つ持ち、
-- 追加するボタンの内容量のメニューを再現する。vrt-catalog-3 は追加した商品（vrt-food-archived）が保管庫にあり、
-- 「保管庫から戻す」を再現する。画像は R2 に置けないため持たない
INSERT INTO catalog_food_products (id, name, manufacturer, kcal_per_100g, package_amount_g, package_unit, nutrition_type, texture_type, life_stages, target_breed, package_sizes, created_at, updated_at)
VALUES
  ('vrt-catalog-1', 'VRTテストフード', 'VRTフーズ', 350, 1000, NULL, 'complete', 'dry', '["adult","senior"]', 'ペルシャ',
    '[{"amountG":1000,"unit":null}]',
    strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00')),
  ('vrt-catalog-2', 'VRTまぐろパウチ', 'VRTフーズ', 70, 40, '袋', 'general', 'wet', '["kitten"]', NULL,
    '[{"amountG":40,"unit":"袋"},{"amountG":160,"unit":null}]',
    strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00')),
  ('vrt-catalog-3', 'VRTキトンフード', 'VRTフーズ', 400, 800, NULL, 'complete', 'dry', '["kitten"]', NULL,
    '[{"amountG":800,"unit":null}]',
    strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

-- メーカー名・対象の猫・猫種も入れ、商品一覧のカードで表示されるケースを再現する
INSERT INTO food_products (id, name, manufacturer, kcal_per_100g, package_amount_g, nutrition_type, texture_type, life_stages, target_breed, catalog_food_product_id, created_at, updated_at)
VALUES ('vrt-food-1', 'VRTテストフード', 'VRTフーズ', 350, 1000, 'complete', 'dry', '["adult","senior"]', 'ペルシャ', 'vrt-catalog-1',
  strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

-- 保管庫に移した商品。保管庫のページと、検索結果の「保管庫から戻す」にだけ出て、一覧・選択肢には出ない
INSERT INTO food_products (id, name, manufacturer, kcal_per_100g, package_amount_g, nutrition_type, texture_type, life_stages, target_breed, catalog_food_product_id, created_at, updated_at, archived_at)
VALUES ('vrt-food-archived', 'VRTキトンフード', 'VRTフーズ', 400, 800, 'complete', 'dry', '["kitten"]', NULL, 'vrt-catalog-3',
  strftime('%s', '2024-05-01 00:00:00'), strftime('%s', '2024-05-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

-- 掃除記録: target-1 は記録あり、target-2 は記録なし（ネストした一覧の両ケースに使う）。
-- target-1 は前回の実施が 2024-06-01 で実行日には常に期限超過になるため、通知時刻も
-- 設定して「期限超過」と「○○に通知」のバッジが並ぶケースを再現する
INSERT INTO cleaning_targets (id, cat_id, name, frequency_value, frequency_unit, notify_time, is_active, sort_order, created_at, updated_at)
VALUES ('vrt-clean-target-1', 'vrt-cat-populated', 'トイレ掃除', 30, 'days', '09:00', 1, 0,
  strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

INSERT INTO cleaning_targets (id, cat_id, name, frequency_value, frequency_unit, is_active, sort_order, created_at, updated_at)
VALUES ('vrt-clean-target-2', 'vrt-cat-populated', 'ケージ掃除', 14, 'days', 1, 1,
  strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

INSERT INTO cleaning_records (id, cat_id, cleaning_target_id, performed_at, created_at, updated_at)
VALUES ('vrt-clean-record-1', 'vrt-cat-populated', 'vrt-clean-target-1', strftime('%s', '2024-06-01 09:00:00'),
  strftime('%s', '2024-06-01 09:00:00'), strftime('%s', '2024-06-01 09:00:00'));

INSERT INTO hospital_visits (id, cat_id, visited_at, reason, created_at, updated_at)
VALUES ('vrt-hospital-1', 'vrt-cat-populated', strftime('%s', '2024-06-05 09:00:00'), '定期健診',
  strftime('%s', '2024-06-05 09:00:00'), strftime('%s', '2024-06-05 09:00:00'));

INSERT INTO expense_records (id, spent_at, amount_yen, category, created_at, updated_at)
VALUES ('vrt-expense-1', strftime('%s', '2024-06-10 00:00:00'), 3000, 'food',
  strftime('%s', '2024-06-10 00:00:00'), strftime('%s', '2024-06-10 00:00:00'));

INSERT INTO expense_record_cats (expense_record_id, cat_id)
VALUES ('vrt-expense-1', 'vrt-cat-populated');

-- 一覧・タイムラインで備考の表示も撮るため、備考を入れておく
INSERT INTO feeding_records (id, cat_id, occurred_at, memo, created_at, updated_at)
VALUES ('vrt-feeding-1', 'vrt-cat-populated', strftime('%s', '2024-06-15 08:00:00'), 'ぬるま湯でふやかしてあげた',
  strftime('%s', '2024-06-15 08:00:00'), strftime('%s', '2024-06-15 08:00:00'));

INSERT INTO feeding_record_items (id, feeding_record_id, food_product_id, given_amount_g, leftover_amount_g, estimated_intake_g, estimated_kcal, sort_order)
VALUES ('vrt-feeding-item-1', 'vrt-feeding-1', 'vrt-food-1', 50, 0, 50, 175, 0);

-- あいまいモードのごはん記録。量った量は持たず、段階と基準量・増減率、それらから計算した推定値を持つ
-- 黒系の毛色（黒と茶）の猫。猫のページのアイコンで、2 色の斑で塗り、ライトテーマでは目・口を白に、耳の内側を塗らない見た目を撮る
-- メモリー（思い出）へ移した猫。猫一覧のバッジ・猫の詳細・編集・記録一覧・タイムラインの見た目を撮る。
-- メモリーへ移した日（2024-06-20）より後の体重記録は、タイムラインには出ず、体重記録の一覧には出る
INSERT INTO cats (id, name, sex, birth_date, breed, adopted_at, coat_color, memorial_date, created_at, updated_at)
VALUES ('vrt-cat-memorial', 'VRT思い出猫', 'male', '2010-03-10', '雑種', '2010-05-01', 'cream', '2024-06-20',
  strftime('%s', '2024-05-29 00:00:00'), strftime('%s', '2024-05-29 00:00:00'));

INSERT INTO weight_records (id, cat_id, occurred_at, input_method, cat_weight_kg, bcs, created_at, updated_at)
VALUES ('vrt-memorial-weight-1', 'vrt-cat-memorial', strftime('%s', '2024-06-18 09:00:00'), 'direct', 3.6, 2,
  strftime('%s', '2024-06-18 09:00:00'), strftime('%s', '2024-06-18 09:00:00')),
  ('vrt-memorial-weight-2', 'vrt-cat-memorial', strftime('%s', '2024-06-25 09:00:00'), 'direct', 3.5, 2,
  strftime('%s', '2024-06-25 09:00:00'), strftime('%s', '2024-06-25 09:00:00'));

INSERT INTO cats (id, name, sex, birth_date, breed, adopted_at, coat_color, created_at, updated_at)
VALUES ('vrt-cat-approximate', 'VRTあいまい猫', 'unknown', NULL, NULL, NULL, 'tortoiseshell',
  strftime('%s', '2024-05-30 00:00:00'), strftime('%s', '2024-05-30 00:00:00'));

INSERT INTO feeding_records (id, cat_id, occurred_at, mode, given_amount_rate, leftover_rate, created_at, updated_at)
VALUES ('vrt-feeding-approximate-1', 'vrt-cat-approximate', strftime('%s', '2024-06-15 08:00:00'), 'approximate', 5, 5,
  strftime('%s', '2024-06-15 08:00:00'), strftime('%s', '2024-06-15 08:00:00')),
  ('vrt-feeding-approximate-yesterday', 'vrt-cat-approximate',
  strftime('%s', date('now', '+9 hours', '-1 day') || ' 18:30:00'), 'approximate', 5, 5,
  strftime('%s', '2024-06-15 08:00:00'), strftime('%s', '2024-06-15 08:00:00')),
  ('vrt-feeding-approximate-today', 'vrt-cat-approximate',
  strftime('%s', date('now', '+9 hours') || ' 08:00:00'), 'approximate', 5, 5,
  strftime('%s', '2024-06-15 08:00:00'), strftime('%s', '2024-06-15 08:00:00'));

INSERT INTO feeding_record_items (id, feeding_record_id, food_product_id, given_amount_level, leftover_level, base_amount, estimated_intake_g, estimated_kcal, sort_order)
VALUES ('vrt-feeding-approximate-item-1', 'vrt-feeding-approximate-1', 'vrt-food-1', 'normal', 'little', 50, 47.5, 166.25, 0),
  ('vrt-feeding-approximate-item-yesterday', 'vrt-feeding-approximate-yesterday', 'vrt-food-1', 'normal', 'little', 50, 47.5, 166.25, 0),
  ('vrt-feeding-approximate-item-today', 'vrt-feeding-approximate-today', 'vrt-food-1', 'normal', 'little', 50, 47.5, 166.25, 0);

INSERT INTO feeding_presets (id, name, mode, created_at, updated_at)
VALUES ('vrt-preset-strict', 'VRT朝ごはん', 'strict',
  strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

INSERT INTO feeding_preset_items (id, preset_id, food_product_id, given_amount_g, sort_order)
VALUES ('vrt-preset-strict-item-1', 'vrt-preset-strict', 'vrt-food-1', 50, 0);

INSERT INTO feeding_presets (id, name, mode, given_amount_rate, leftover_rate, created_at, updated_at)
VALUES ('vrt-preset-approximate', 'VRTおやつ', 'approximate', 10, 5,
  strftime('%s', '2024-06-02 00:00:00'), strftime('%s', '2024-06-02 00:00:00'));

INSERT INTO feeding_preset_items (id, preset_id, food_product_id, given_amount_level, base_amount, sort_order)
VALUES ('vrt-preset-approximate-item-1', 'vrt-preset-approximate', 'vrt-food-1', 'less', 20, 0);

-- 服薬予定: med-1 は投薬実績あり、med-2 はなし（ネストした一覧の両ケースに使う）
INSERT INTO medications (id, cat_id, name, dose_amount, doses_per_day, start_date, created_at, updated_at)
VALUES ('vrt-med-1', 'vrt-cat-populated', 'VRT抗生剤', '1錠', 2, '2024-06-01',
  strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

INSERT INTO medications (id, cat_id, name, dose_amount, doses_per_day, start_date, created_at, updated_at)
VALUES ('vrt-med-2', 'vrt-cat-populated', 'VRT整腸剤', '0.5錠', 1, '2024-06-01',
  strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

-- 服薬歴: 終了予定日を過ぎた服薬予定（折りたたんだ「服薬歴」に表示される）
INSERT INTO medications (id, cat_id, name, dose_amount, doses_per_day, start_date, end_date, created_at, updated_at)
VALUES ('vrt-med-3', 'vrt-cat-populated', 'VRT点眼薬', '1滴', 3, '2024-05-01', '2024-05-14',
  strftime('%s', '2024-05-01 00:00:00'), strftime('%s', '2024-05-01 00:00:00'));

INSERT INTO medication_doses (id, cat_id, medication_id, occurred_at, was_administered, created_at, updated_at)
VALUES ('vrt-dose-1', 'vrt-cat-populated', 'vrt-med-1', strftime('%s', '2024-06-02 08:00:00'), 1,
  strftime('%s', '2024-06-02 08:00:00'), strftime('%s', '2024-06-02 08:00:00'));

INSERT INTO poop_records (id, cat_id, occurred_at, consistency, created_at, updated_at)
VALUES ('vrt-poop-1', 'vrt-cat-populated', strftime('%s', '2024-06-12 08:00:00'), 'normal',
  strftime('%s', '2024-06-12 08:00:00'), strftime('%s', '2024-06-12 08:00:00'));

INSERT INTO shampoo_records (id, cat_id, performed_at, created_at, updated_at)
VALUES ('vrt-shampoo-1', 'vrt-cat-populated', strftime('%s', '2024-06-08 10:00:00'),
  strftime('%s', '2024-06-08 10:00:00'), strftime('%s', '2024-06-08 10:00:00'));

-- ブラッシング: 任意の項目をすべて入力した記録（一覧のカードとタイムラインで項目の並びを撮る）
INSERT INTO brushing_records (id, cat_id, performed_at, duration_minutes, shed_amount, has_mats, has_skin_issue, memo, created_at, updated_at)
VALUES ('vrt-brushing-1', 'vrt-cat-populated', strftime('%s', '2024-06-16 20:00:00'), 10, 'more', 1, 0,
  'お腹の毛玉をほぐした。',
  strftime('%s', '2024-06-16 20:00:00'), strftime('%s', '2024-06-16 20:00:00'));

INSERT INTO symptoms (id, cat_id, symptom_type, onset_at, status, created_at, updated_at)
VALUES ('vrt-symptom-1', 'vrt-cat-populated', 'くしゃみ', strftime('%s', '2024-06-03 09:00:00'), 'resolved',
  strftime('%s', '2024-06-03 09:00:00'), strftime('%s', '2024-06-03 09:00:00'));

INSERT INTO vomit_records (id, cat_id, occurred_at, created_at, updated_at)
VALUES ('vrt-vomit-1', 'vrt-cat-populated', strftime('%s', '2024-06-11 07:00:00'),
  strftime('%s', '2024-06-11 07:00:00'), strftime('%s', '2024-06-11 07:00:00'));

INSERT INTO water_records (id, cat_id, occurred_at, measurement_method, supplied_amount_ml, created_at, updated_at)
VALUES ('vrt-water-1', 'vrt-cat-populated', strftime('%s', '2024-06-14 09:00:00'), 'measuring_cup', 200,
  strftime('%s', '2024-06-14 09:00:00'), strftime('%s', '2024-06-14 09:00:00'));

-- 一覧・タイムラインで備考の表示も撮るため、備考を入れておく
INSERT INTO weight_records (id, cat_id, occurred_at, input_method, cat_weight_kg, bcs, memo, created_at, updated_at)
VALUES ('vrt-weight-1', 'vrt-cat-populated', strftime('%s', '2024-06-09 08:00:00'), 'direct', 4.2, 3, 'ごはんの前に量った',
  strftime('%s', '2024-06-09 08:00:00'), strftime('%s', '2024-06-09 08:00:00'));

-- メモ: 日付ありと日付なし（recorded_at が NULL）を1件ずつ登録する（一覧で両方のカードの表示を撮る。
-- 日付なしはタイムラインに出ない）。改行を含めて、本文の折り返し表示も撮る
INSERT INTO memo_records (id, cat_id, recorded_at, content, created_at, updated_at)
VALUES ('vrt-memo-1', 'vrt-cat-populated', strftime('%s', '2024-06-20 21:00:00'),
  'ブラッシングを嫌がらなくなった。' || char(10) || '新しいブラシが気に入ったみたい。',
  strftime('%s', '2024-06-20 21:00:00'), strftime('%s', '2024-06-20 21:00:00'));

INSERT INTO memo_records (id, cat_id, content, created_at, updated_at)
VALUES ('vrt-memo-2', 'vrt-cat-populated', '好きなおもちゃは羽根のついたじゃらし。',
  strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

-- メモのラベル: 2 つ付いたメモと 1 つ付いたメモを用意し、付いていないラベルも 1 つ残す
-- （ラベルの管理ページで、削除できるラベルとできないラベルの両方のダイアログを撮る）
INSERT INTO memo_labels (id, household_id, name, created_at, updated_at)
VALUES
  ('vrt-memo-label-care', 'vrt-household', 'お手入れ',
    strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00')),
  ('vrt-memo-label-like', 'vrt-household', '好きなもの',
    strftime('%s', '2024-06-02 00:00:00'), strftime('%s', '2024-06-02 00:00:00')),
  ('vrt-memo-label-hospital', 'vrt-household', '病院',
    strftime('%s', '2024-06-03 00:00:00'), strftime('%s', '2024-06-03 00:00:00'));

INSERT INTO memo_record_labels (memo_record_id, memo_label_id)
VALUES
  ('vrt-memo-1', 'vrt-memo-label-care'),
  ('vrt-memo-1', 'vrt-memo-label-like'),
  ('vrt-memo-2', 'vrt-memo-label-like');

-- vrt-cat-busy: 水の記録を 1 ページの表示件数（50 件）より 1 件多い 51 件登録する（記録一覧の
-- ページングの表示用。1 ページ目は 50 件、2 ページ目は 1 件になる）。2024-01-01 から 1 日 1 件で、
-- タイムラインの VRT で撮る月（2024-06）とその前後の月にかからないようにする
INSERT INTO water_records (id, cat_id, occurred_at, measurement_method, supplied_amount_ml, created_at, updated_at)
WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 51)
SELECT 'vrt-busy-water-' || n, 'vrt-cat-busy',
  strftime('%s', '2024-01-01 09:00:00', '+' || (n - 1) || ' days'), 'measuring_cup', 200,
  strftime('%s', '2024-01-01 09:00:00', '+' || (n - 1) || ' days'),
  strftime('%s', '2024-01-01 09:00:00', '+' || (n - 1) || ' days')
FROM seq;

-- vrt-cat-busy: 2024-06-18 に5種類の記録を登録する（カレンダーは4種類まで表示し、残りを「+1」にする）
INSERT INTO poop_records (id, cat_id, occurred_at, consistency, created_at, updated_at)
VALUES ('vrt-busy-poop-1', 'vrt-cat-busy', strftime('%s', '2024-06-18 08:00:00'), 'normal',
  strftime('%s', '2024-06-18 08:00:00'), strftime('%s', '2024-06-18 08:00:00'));

INSERT INTO weight_records (id, cat_id, occurred_at, input_method, cat_weight_kg, bcs, created_at, updated_at)
VALUES ('vrt-busy-weight-1', 'vrt-cat-busy', strftime('%s', '2024-06-18 09:00:00'), 'direct', 3.8, 3,
  strftime('%s', '2024-06-18 09:00:00'), strftime('%s', '2024-06-18 09:00:00'));

INSERT INTO vomit_records (id, cat_id, occurred_at, created_at, updated_at)
VALUES ('vrt-busy-vomit-1', 'vrt-cat-busy', strftime('%s', '2024-06-18 10:00:00'),
  strftime('%s', '2024-06-18 10:00:00'), strftime('%s', '2024-06-18 10:00:00'));

INSERT INTO shampoo_records (id, cat_id, performed_at, created_at, updated_at)
VALUES ('vrt-busy-shampoo-1', 'vrt-cat-busy', strftime('%s', '2024-06-18 11:00:00'),
  strftime('%s', '2024-06-18 11:00:00'), strftime('%s', '2024-06-18 11:00:00'));

INSERT INTO symptoms (id, cat_id, symptom_type, onset_at, status, created_at, updated_at)
VALUES ('vrt-busy-symptom-1', 'vrt-cat-busy', 'くしゃみ', strftime('%s', '2024-06-18 12:00:00'), 'resolved',
  strftime('%s', '2024-06-18 12:00:00'), strftime('%s', '2024-06-18 12:00:00'));

-- 通院記録の作成時に「支出記録と紐付けますか？」のモーダルを出すための、同じ日（2024-05-20）の
-- 「病院」の支出記録。候補が複数のとき（ラジオボタンで選ぶ形）を撮るため 2 件にする。
-- 既存の VRT が表示する 2024-06 や vrt-cat-populated・vrt-cat-empty の一覧に出ないよう、
-- 別の月の vrt-cat-busy の支出にする
INSERT INTO expense_records (id, spent_at, amount_yen, category, memo, created_at, updated_at)
VALUES ('vrt-expense-hospital-1', strftime('%s', '2024-05-20 00:00:00'), 11000, 'hospital', '2匹分の診察代',
  strftime('%s', '2024-05-20 00:00:00'), strftime('%s', '2024-05-20 00:00:00'));

INSERT INTO expense_records (id, spent_at, amount_yen, category, created_at, updated_at)
VALUES ('vrt-expense-hospital-2', strftime('%s', '2024-05-20 00:00:00'), 1500, 'hospital',
  strftime('%s', '2024-05-20 00:00:01'), strftime('%s', '2024-05-20 00:00:01'));

INSERT INTO expense_record_cats (expense_record_id, cat_id)
VALUES ('vrt-expense-hospital-1', 'vrt-cat-busy'), ('vrt-expense-hospital-2', 'vrt-cat-busy');

-- AIとの接続（設定の「AIとの接続」の一覧用）。`@cloudflare/workers-oauth-provider` が
-- `oauth_kv_entries` に保存するのと同じキー・形式で、VRT ユーザーが同意した接続を 1 件と、
-- 接続したクライアントの登録を入れる（src/features/mcp/connections.ts 参照）。
-- createdAt は unix 秒の固定値（2024-06-01 00:00:00 UTC）
INSERT INTO oauth_kv_entries (key, value)
VALUES ('client:vrt-client', '{"clientId":"vrt-client","clientName":"ChatGPT","redirectUris":["https://chatgpt.com/connector/oauth/callback"]}'),
  ('grant:vrt-user:vrtGrant', '{"id":"vrtGrant","clientId":"vrt-client","userId":"vrt-user","scope":[],"metadata":{},"encryptedProps":"","createdAt":1717200000,"redirectUri":"https://chatgpt.com/connector/oauth/callback"}');

-- 上の接続を最後に使った日時（src/features/mcp/usages.ts 参照）。unix 秒の固定値
-- （2024-06-02 01:00:00 UTC）
INSERT INTO mcp_connection_usages (user_id, grant_id, last_used_at)
VALUES ('vrt-user', 'vrtGrant', 1717290000);

-- 上の接続に許可した範囲（設定の「AIとの接続」の許可する範囲のページ用）。許可したものだけを持つため、
-- 家の「読む」が「一部」になるよう、VRT の家の猫のうち 2 匹だけの読み取りと、一部の書き込み・操作を許可する
INSERT INTO mcp_permissions (user_id, client_id, readable_household_ids, readable_cat_ids, readable_record_types, writable_record_types, household_operations)
VALUES ('vrt-user', 'vrt-client', '["vrt-household"]', '["vrt-cat-populated","vrt-cat-busy"]',
  '{"vrt-cat-populated":["feeding","poop","weight","vomit","water","shampoo","brushing","cleaning","symptom","medicationDose","hospitalVisit","expense","memo"],"vrt-cat-busy":["feeding","poop","weight"]}',
  '{"vrt-cat-populated":["feeding","weight"]}', '{"vrt-household":["foodProduct:read","feedingPreset:read"]}');

-- 管理画面の「AIとの接続」（packages/admin）で、アイコンを設定していないプロバイダーの表示を撮るための接続。
-- メインアプリの VRT のユーザー（vrt-user）の設定の一覧に出ないよう、VRT招待者が同意した接続にする
INSERT INTO oauth_kv_entries (key, value)
VALUES ('client:vrt-client-agent', '{"clientId":"vrt-client-agent","clientName":"VRT エージェント","redirectUris":["https://agent.example.com/oauth/callback"]}'),
  ('grant:vrt-inviter:vrtAgentGrant', '{"id":"vrtAgentGrant","clientId":"vrt-client-agent","userId":"vrt-inviter","scope":[],"metadata":{},"encryptedProps":"","createdAt":1717200000,"redirectUri":"https://agent.example.com/oauth/callback"}');

-- API トークン（設定の「APIトークン」の一覧・許可する範囲のページ用）。トークンそのものは保存しないため、
-- ハッシュは API に使えない適当な値にする。有効期限は、実行日時によらず期限内・期限切れになる固定値にする。
-- 許可する範囲は、期限内のトークンだけ VRT テスト猫の体重の読み書きを許可する
-- - vrt-api-token-active    : 期限内で、使われている
-- - vrt-api-token-unlimited : 期限なしで、まだ使われていない
-- - vrt-api-token-expired   : 期限切れ
INSERT INTO api_tokens (id, user_id, name, token_hash, expires_at, readable_household_ids, readable_cat_ids, readable_record_types, writable_record_types, created_at, updated_at)
VALUES
  ('vrt-api-token-active', 'vrt-user', '体重計との連携', 'vrt-api-token-hash-active', strftime('%s', '2099-01-01 00:00:00'),
    '["vrt-household"]', '["vrt-cat-populated"]', '{"vrt-cat-populated":["weight"]}',
    '{"vrt-cat-populated":["weight"]}', strftime('%s', '2024-06-03 00:00:00'), strftime('%s', '2024-06-03 00:00:00')),
  ('vrt-api-token-unlimited', 'vrt-user', 'バックアップ', 'vrt-api-token-hash-unlimited', NULL,
    '[]', '[]', '{}', '{}', strftime('%s', '2024-06-02 00:00:00'), strftime('%s', '2024-06-02 00:00:00')),
  ('vrt-api-token-expired', 'vrt-user', '動作確認', 'vrt-api-token-hash-expired', strftime('%s', '2024-06-02 00:00:00'),
    '[]', '[]', '{}', '{}', strftime('%s', '2024-06-01 00:00:00'), strftime('%s', '2024-06-01 00:00:00'));

-- API のアクセス履歴。一覧には、トークンごとの最も新しい日時を最終利用日時として表示する
INSERT INTO api_access_logs (id, api_token_id, method, path, status, ip_address, user_agent, created_at)
VALUES
  ('vrt-api-log-1', 'vrt-api-token-active', 'GET', '/api/v1/cats', 200, '192.0.2.1', 'curl/8.0', strftime('%s', '2024-06-05 01:00:00')),
  ('vrt-api-log-2', 'vrt-api-token-active', 'POST', '/api/v1/cats/vrt-cat-populated/weight-records', 201, '192.0.2.1', 'curl/8.0', strftime('%s', '2024-06-06 01:00:00')),
  ('vrt-api-log-3', 'vrt-api-token-expired', 'GET', '/api/v1/cats', 200, '192.0.2.1', 'curl/8.0', strftime('%s', '2024-06-01 01:00:00'));

-- ここまでに登録した猫をすべて VRT 用の家に所属させる
UPDATE cats SET household_id = 'vrt-household' WHERE id LIKE 'vrt-cat-%';

-- 支出記録は家に属するため、ここまでに登録した支出記録も VRT 用の家の支出にする
UPDATE expense_records SET household_id = 'vrt-household' WHERE id LIKE 'vrt-expense-%';

-- ごはん商品・プリセットも家に属するため、ここまでに登録した商品・プリセットも VRT 用の家のものにする
UPDATE food_products SET household_id = 'vrt-household' WHERE id LIKE 'vrt-food-%';
UPDATE feeding_presets SET household_id = 'vrt-household' WHERE id LIKE 'vrt-preset-%';

-- 記録を作成・編集した人（編集ボタンの左のアイコン、#529）。記録の一覧とタイムラインで次の表示を撮る。
-- ユーザーを増やすと家のメンバー一覧などほかのスナップショットが変わるため、既存の 2 人と
-- 上の AI との接続（ChatGPT）・登録の無い接続（ロボットのアイコン）を組み合わせる。
-- vrt-inviter は VRT の家にいないため、アイコン画像の無い表示になる。
-- ここに無い記録は、履歴を残し始める前の記録として何も表示しない
-- - vrt-poop-1   : 4 人（2 人まで表示し、残りを「+2」にまとめる。アイコンを押すと編集履歴を表示する、#534）
-- - vrt-weight-1 : 画面からの操作と ChatGPT からの操作（ユーザーとアプリのアイコンの重なり）
-- - vrt-vomit-1  : 1 人だけ
-- - vrt-memo-1   : わからないアプリからの操作（ロボットのアイコン）と、API からの操作（API のアイコン）
INSERT INTO record_change_logs (id, record_type, record_id, action, user_id, mcp_client_id, created_at)
VALUES
  ('vrt-log-poop-1', 'poop_record', 'vrt-poop-1', 'create', 'vrt-user', NULL, strftime('%s', '2024-06-12 08:00:00')),
  ('vrt-log-poop-2', 'poop_record', 'vrt-poop-1', 'update', 'vrt-user', 'vrt-client', strftime('%s', '2024-06-12 09:00:00')),
  ('vrt-log-poop-3', 'poop_record', 'vrt-poop-1', 'update', 'vrt-inviter', NULL, strftime('%s', '2024-06-12 10:00:00')),
  ('vrt-log-poop-4', 'poop_record', 'vrt-poop-1', 'update', 'vrt-user', 'vrt-unknown-client', strftime('%s', '2024-06-12 11:00:00')),
  ('vrt-log-weight-1', 'weight_record', 'vrt-weight-1', 'create', 'vrt-user', NULL, strftime('%s', '2024-06-09 08:00:00')),
  ('vrt-log-weight-2', 'weight_record', 'vrt-weight-1', 'update', 'vrt-user', 'vrt-client', strftime('%s', '2024-06-09 09:00:00')),
  ('vrt-log-vomit-1', 'vomit_record', 'vrt-vomit-1', 'create', 'vrt-user', NULL, strftime('%s', '2024-06-11 07:00:00')),
  ('vrt-log-memo-1', 'memo_record', 'vrt-memo-1', 'create', 'vrt-user', 'vrt-unknown-client', strftime('%s', '2024-06-20 21:00:00'));

INSERT INTO record_change_logs (id, record_type, record_id, action, user_id, api_token_id, created_at)
VALUES
  ('vrt-log-memo-2', 'memo_record', 'vrt-memo-1', 'update', 'vrt-user', 'vrt-api-token-active', strftime('%s', '2024-06-20 22:00:00'));

-- お問い合わせ（#689）。VRT ユーザーの、運営が返信したお問い合わせと、返信を待っているお問い合わせ。
-- 会話のページ（/contact/vrt-inquiry-replied）で、ユーザーのメッセージと運営の返信の並びを撮る
INSERT INTO inquiries (id, user_id, last_message_sender, last_message_at, created_at)
VALUES
  ('vrt-inquiry-replied', 'vrt-user', 'admin', strftime('%s', '2024-06-21 10:00:00'), strftime('%s', '2024-06-20 09:00:00')),
  ('vrt-inquiry-awaiting', 'vrt-user', 'user', strftime('%s', '2024-06-22 12:00:00'), strftime('%s', '2024-06-22 12:00:00'));

INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at)
VALUES
  ('vrt-inquiry-message-1', 'vrt-inquiry-replied', 'user',
    '体重のグラフを「半年」にすると、先月の記録が表示されません。
スマートフォン（iPhone）のホーム画面に追加したアプリから見ています。',
    strftime('%s', '2024-06-20 09:00:00')),
  ('vrt-inquiry-message-2', 'vrt-inquiry-replied', 'admin',
    'お問い合わせありがとうございます。
先月の記録が表示されない不具合を確認し、修正しました。お手数ですが、もう一度グラフを開いてみてください。',
    strftime('%s', '2024-06-21 10:00:00')),
  ('vrt-inquiry-message-3', 'vrt-inquiry-awaiting', 'user',
    'ごはんの記録に、おやつの回数も残せるとうれしいです。',
    strftime('%s', '2024-06-22 12:00:00'));

-- 解決済み・クローズにしたお問い合わせ（#796）。ユーザーが解決済みにしたもの（/contact/vrt-inquiry-resolved で
-- 会話の最後に終えたことと、続きの代わりの案内を撮る）と、運営がクローズしたもの
INSERT INTO inquiries (id, user_id, last_message_sender, last_message_at, created_at, status, closed_at, closed_by)
VALUES
  ('vrt-inquiry-resolved', 'vrt-user', 'admin', strftime('%s', '2024-06-19 10:00:00'), strftime('%s', '2024-06-18 20:00:00'),
    'resolved', strftime('%s', '2024-06-19 12:30:00'), 'user'),
  ('vrt-inquiry-closed', 'vrt-user', 'user', strftime('%s', '2024-06-15 08:00:00'), strftime('%s', '2024-06-15 08:00:00'),
    'closed', strftime('%s', '2024-06-16 09:00:00'), 'admin');

INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at)
VALUES
  ('vrt-inquiry-message-4', 'vrt-inquiry-resolved', 'user',
    '家に招待した家族が、ねこの記録を見られないようです。',
    strftime('%s', '2024-06-18 20:00:00')),
  ('vrt-inquiry-message-5', 'vrt-inquiry-resolved', 'admin',
    'お問い合わせありがとうございます。
招待の URL から「参加する」を押すと、家のねこの記録を見られるようになります。ご家族の方に、もう一度招待の URL を開いてもらえますか。',
    strftime('%s', '2024-06-19 10:00:00')),
  ('vrt-inquiry-message-6', 'vrt-inquiry-closed', 'user',
    'アプリの文字をもう少し大きくしたいです。',
    strftime('%s', '2024-06-15 08:00:00'));

-- 運営からのお知らせ（#806）。詳細のページ（/announcements/vrt-announcement-1）で、本文の改行と URL のリンクを撮る。
-- 通知（notifications）を作ると、ヘッダーの未読の件数がすべてのページに出るため、お知らせだけを作る
INSERT INTO announcements (id, title, body, sends_push, sends_email, created_at)
VALUES
  ('vrt-announcement-1', 'プライバシーポリシーを改定します',
    'いつも CANSHI をご利用いただきありがとうございます。
プライバシーポリシーを改定し、2024年7月1日から適用します。

変わるところは、次のページで見られます。
https://canshi.app/privacy/changes

ご不明な点は、設定の「お問い合わせ」からお知らせください。',
    1, 1, strftime('%s', '2024-06-23 03:00:00')),
  ('vrt-announcement-2', 'メンテナンスのお知らせ',
    '2024年6月25日 2:00〜4:00 のあいだ、メンテナンスのため CANSHI を使えなくなります。',
    1, 0, strftime('%s', '2024-06-20 03:00:00'));

-- 通知設定の「メールでの通知」を、オンの状態（テストメールのボタンが出る）で撮る
INSERT INTO email_subscriptions (user_id, created_at)
VALUES ('vrt-user', strftime('%s', '2024-06-01 00:00:00'));

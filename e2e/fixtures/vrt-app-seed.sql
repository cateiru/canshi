-- メインアプリ専用。管理画面のユーザー数や所属する家を変えないよう、vrt.setup.ts で投入する。
UPDATE users SET email = 'vrt-inviter@example.com' WHERE id = 'vrt-inviter';

INSERT OR IGNORE INTO users (id, name, role, email, created_at, updated_at)
VALUES ('vrt-member', 'VRTメンバー', 'member', 'vrt-member@example.com', 1717372800, 1717372800);

-- アカウントの削除は、公開するまで管理者だけに出す。その画面を撮るため、2 人とも管理者にする（#1053 で外す）。
UPDATE users SET role = 'admin' WHERE id IN ('vrt-inviter', 'vrt-member');

INSERT OR IGNORE INTO household_members (household_id, user_id, role, created_at)
VALUES ('vrt-invite-household', 'vrt-member', 'member', 1717372800);

-- 繰り返し撮影しても、オーナーの端末一覧には固定の端末と今回ログインする端末だけを表示する。
DELETE FROM login_sessions WHERE user_id = 'vrt-inviter' AND id <> 'vrt-inviter-session';
DELETE FROM login_sessions WHERE user_id = 'vrt-member';

-- 招待元の家にはねこを増やさず、オーナーだけがいっしょに暮らすねこをもう一つの家に登録する。
-- 一般メンバーは0匹、オーナーは1匹の状態でトップページの遷移先を撮影できる。
INSERT OR IGNORE INTO households (id, name, created_at, updated_at)
VALUES ('vrt-media-household', 'VRTメディアの家', 1717372800, 1717372800);

INSERT OR IGNORE INTO household_members (household_id, user_id, role, created_at)
VALUES ('vrt-media-household', 'vrt-inviter', 'owner', 1717372800);

INSERT OR IGNORE INTO cats (id, household_id, name, sex, created_at, updated_at)
VALUES ('vrt-cat-media', 'vrt-media-household', 'VRTメディア猫', 'unknown', 1717372800, 1717372800);

-- 写真と動画の配信は Playwright で固定レスポンスを返す。
INSERT OR IGNORE INTO memo_records (id, cat_id, recorded_at, content, created_at, updated_at)
VALUES ('vrt-memo-media', 'vrt-cat-media', 1717372800, '写真と動画を添付したメモ', 1717372800, 1717372800);

INSERT OR IGNORE INTO media_assets (id, cat_id, record_type, record_id, object_key, thumbnail_object_key, mime_type, width, height, sort_order, created_at)
VALUES
  ('vrt-gallery-photo', 'vrt-cat-media', 'memo_record', 'vrt-memo-media', 'vrt/photo.png', 'vrt/photo-thumb.png', 'image/png', 640, 360, 0, 1717372800),
  ('vrt-gallery-video', 'vrt-cat-media', 'memo_record', 'vrt-memo-media', 'vrt/video.webm', 'vrt/video-thumb.png', 'video/webm', 320, 240, 1, 1717372800);

-- 通知センターで撮る本人宛ての通知。実行日時によって既読状態や件数が変わらないよう固定する。
INSERT OR IGNORE INTO notifications (id, user_id, kind, dedupe_key, title, body, url, due_at, status, read_at, created_at, updated_at)
VALUES
  ('vrt-notification-pending', 'vrt-inviter', 'announcement', 'vrt-notification-pending',
    'メンテナンスのお知らせ', '2024年6月25日にメンテナンスを予定しています。',
    '/announcements/vrt-announcement-2', 1717372800, 'pending', 1717372800, 1717372800, 1717372800),
  ('vrt-notification-done', 'vrt-inviter', 'announcement', 'vrt-notification-done',
    'プライバシーポリシーを改定します', '2024年7月1日から適用します。',
    '/announcements/vrt-announcement-1', 1717286400, 'done', 1717286400, 1717286400, 1717286400);

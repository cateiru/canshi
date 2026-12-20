/**
 * お知らせを送る期限（時間）。未対応になってからこの時間を過ぎたお知らせは、メールで送らない。
 * 送信に失敗し続けたときに、古いお知らせをいつまでも送り直さないようにする
 */
export const EMAIL_MAX_AGE_HOURS = 24;

/**
 * お知らせのメール（テストメールを含む）を 1 日（直近 24 時間）に送る上限の数。送信の上限は Cloudflare のアカウントごとで
 * （2026-12 時点で 1 日 200 通）、ログインのコードのメール（Auth0）と分け合う。お知らせで使い切って
 * ログインできなくならないよう、その半分までにする。Cloudflare の上限が上がったら、ここも上げる
 */
export const MAX_EMAILS_PER_DAY = 100;

/** 1 通のメールにまとめるお知らせの上限の数。超えた分は次のスケジュール実行で送る */
export const MAX_NOTIFICATIONS_PER_EMAIL = 50;

/** 通知設定のページ。メールを止めるときの案内に載せる */
export const NOTIFICATION_SETTINGS_PATH = "/settings/notifications";

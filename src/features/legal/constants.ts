/** 利用規約のページの URL。ログインしていなくても見られる（`src/features/auth/domain/publicPaths.ts`） */
export const TERMS_PATH = "/terms";

/** 利用規約の差分のページの URL。使い方は `PRIVACY_CHANGES_PATH` と同じ */
export const TERMS_CHANGES_PATH = `${TERMS_PATH}/changes`;

/** プライバシーポリシーのページの URL。ログインしていなくても見られる */
export const PRIVACY_PATH = "/privacy";

/**
 * プライバシーポリシーの差分のページの URL。最後の改定を表示する。改定ごとの差分は、この下に適用を
 * 始める日を付けた URL（`/privacy/changes/2026-12-28`）で表示する。ログインしていなくても見られる
 */
export const PRIVACY_CHANGES_PATH = `${PRIVACY_PATH}/changes`;

/**
 * 利用規約を定めた日（`YYYY-MM-DD`）。ページの末尾に制定日として表示する。
 * 規約を変えるときは、変更の効力が生じる日を前もってお知らせし（「本規約の変更」の条）、
 * 改定した日も表示する
 */
export const TERMS_ENACTED_ON = "2026-12-10";

/** プライバシーポリシーを定めた日（`YYYY-MM-DD`）。変えるときの決まりは利用規約と同じ */
export const PRIVACY_ENACTED_ON = "2026-12-10";

/** 紹介ページ（LP、`packages/lp`）の URL */
export const LP_URL = "https://about.canshi.app/";

/** 本サービスを終了するときに、前もってお知らせする日数（「本サービスの終了」の条） */
export const SERVICE_TERMINATION_NOTICE_DAYS = 60;

/**
 * メールでのお問い合わせ先。ログインできないときや、アカウントを登録する前に使う
 * （ログイン中はアプリのお問い合わせ（`/contact`）を使ってもらう）
 */
export const CONTACT_EMAIL = "canshi@cateiru.com";

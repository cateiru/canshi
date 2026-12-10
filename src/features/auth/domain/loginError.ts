/**
 * `/login?error=` の値。`/login/callback` でログインできなかったときに付けて、ログイン画面の文言を出し分ける
 */
export const LOGIN_ERROR = {
  /** state・ID トークンの検証などで失敗した */
  failed: "1",
  /** メールアドレスの確認（Auth0 から届くメールのリンク）が済んでいない */
  unverifiedEmail: "unverified-email",
} as const;

export type LoginErrorCode = (typeof LOGIN_ERROR)[keyof typeof LOGIN_ERROR];

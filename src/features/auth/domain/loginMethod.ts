/** `/login/start` に渡すログイン方法のクエリパラメータの名前 */
export const LOGIN_METHOD_PARAM = "method";

/**
 * ログイン画面のボタンで選ぶログイン方法。
 *
 * - `universal`: Auth0 のログイン画面（Google・パスキー・メールアドレスとパスワード、新規登録）
 * - `emailCode`: メールに届くコードでのログイン（Auth0 のパスワードレスの email 接続）
 *
 * Auth0 では、パスワード・パスキーと同じデータベース接続でメールのコードを使う機能が Early Access のため、
 * メールのコードは別の接続にして、`/authorize` の `connection` で直接開く
 */
export const LOGIN_METHOD = {
  universal: "universal",
  emailCode: "email-code",
} as const;

export type LoginMethod = (typeof LOGIN_METHOD)[keyof typeof LOGIN_METHOD];

/** クエリパラメータの値をログイン方法にする。知らない値は Auth0 のログイン画面にする */
export function parseLoginMethod(
  value: string | null | undefined,
): LoginMethod {
  return value === LOGIN_METHOD.emailCode
    ? LOGIN_METHOD.emailCode
    : LOGIN_METHOD.universal;
}

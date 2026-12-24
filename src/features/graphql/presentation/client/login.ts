import { GraphqlRequestError } from "./request";

/** セッションが切れている・ログアウトしたことによるエラーか */
export function isUnauthenticated(error: unknown): boolean {
  return (
    error instanceof GraphqlRequestError && error.code === "UNAUTHENTICATED"
  );
}

/**
 * ログイン画面へ移り、ログインした後に今のページへ戻す。読んだデータを残さないよう、
 * ページごと読み込み直す（middleware が未ログインのアクセスを移すのと同じ URL）
 */
export function goToLogin(): void {
  const { pathname, search } = window.location;
  window.location.assign(
    `/login?${new URLSearchParams({ callbackUrl: `${pathname}${search}` })}`,
  );
}

/**
 * メールの配信停止（#916）のページのパス。その下のトークンで誰のメールかを表すため、ログインしていなくても
 * 開ける（`src/features/auth/domain/publicPaths.ts`）
 */
const UNSUBSCRIBE_PATH = "/unsubscribe";

/** 配信を止めるかを確かめるページ（`src/app/unsubscribe/[token]/page.tsx`）。メールの本文に載せる */
export function unsubscribePagePath(token: string): string {
  return `${UNSUBSCRIBE_PATH}/${encodeURIComponent(token)}`;
}

/**
 * メールアプリの「配信停止」で、確かめるページを開かずに止めるためのパス
 * （`src/features/email-notifications/presentation/routes.ts`）。`List-Unsubscribe` ヘッダーに載せる
 */
export function oneClickUnsubscribePath(token: string): string {
  return `${unsubscribePagePath(token)}/one-click`;
}

/** 確かめるページが、メールを受け取っているかを読むパス。応答は `UnsubscribeStatus`。使えないトークンなら 404 */
export function unsubscribeStatusPath(token: string): string {
  return `/api/unsubscribe/${encodeURIComponent(token)}`;
}

export type UnsubscribeStatus = {
  /** お知らせをメールでも受け取っているか */
  isSubscribed: boolean;
};

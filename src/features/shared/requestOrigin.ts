/**
 * リクエストのヘッダーから、アクセス先のオリジン（`https://canshi.example.com` など）を組み立てる。
 * 固定の公開 URL を持たないため、ヘルプに載せる URL・ログアウト後の戻り先は、アクセス先のドメインから作る
 */
export function originFromHeaders(requestHeaders: Pick<Headers, "get">) {
  const host =
    requestHeaders.get("x-forwarded-host") ??
    requestHeaders.get("host") ??
    "localhost:3000";
  const protocol =
    requestHeaders.get("x-forwarded-proto") === "http" ? "http" : "https";
  return `${protocol}://${host}`;
}

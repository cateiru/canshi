/** 本文の形式が JSON か（`; charset=utf-8` などが付いていてもよい） */
export function isJsonRequest(headers: Headers): boolean {
  const [mediaType] = (headers.get("Content-Type") ?? "").split(";");
  return mediaType.trim().toLowerCase() === "application/json";
}

/**
 * 別のサイトのページから送られたリクエストか。Cookie はブラウザが自動で付けるため、ほかのサイトに
 * 置かれたフォームやスクリプトから、ログイン中の人になりすまして書き込めないようにする。
 *
 * ブラウザは POST に必ず `Origin` を付け、ページのスクリプトからは変えられない。アクセス先のホストは、
 * Next.js の Server Action の確認と同じく `X-Forwarded-Host`・`Host` から求める（別のサイトから
 * これらを付けるには CORS の許可が要り、GraphQL では許可していない）
 */
export function isCrossSiteRequest(request: Request): boolean {
  const { headers } = request;
  const origin = headers.get("Origin");
  if (origin === null) {
    // `Origin` を付けないのは、Cookie ではなく `Authorization` を使うスマホアプリなど
    return !headers.has("Authorization");
  }
  const host =
    headers.get("X-Forwarded-Host") ??
    headers.get("Host") ??
    new URL(request.url).host;
  // `Origin: null`（サンドボックスの iframe など）は URL として読めない
  return !URL.canParse(origin) || new URL(origin).host !== host;
}

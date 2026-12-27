/** 何も指定していない応答の `Cache-Control`。利用者ごとの内容・Cookie を、ブラウザや途中のキャッシュに残さない */
const DEFAULT_CACHE_CONTROL = "private, no-store";

/**
 * `Cache-Control` のない応答に既定値を入れる。静的なファイルの `_headers` は Worker の応答には効かず、
 * 付け忘れるとブラウザが自分の判断で残すことがあるため、Worker の応答はすべてここを通す
 */
export function withDefaultCacheControl(response: Response): Response {
  if (response.headers.has("Cache-Control")) {
    return response;
  }
  // `Response.redirect` などのヘッダーは書き換えられないため、作り直す
  const copied = new Response(response.body, response);
  copied.headers.set("Cache-Control", DEFAULT_CACHE_CONTROL);
  return copied;
}

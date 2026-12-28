/** お知らせの本文を、文字と URL に分けたもの。`url` はリンクにする */
export type AnnouncementBodyPart = { type: "text" | "url"; value: string };

/**
 * 本文の中の URL。URL に使える半角の文字だけを含めるため、日本語や全角の句読点の前で終わる。
 * 文の終わりの「.」「,」や、URL を囲んだ「)」などは含めない
 */
const URL_PATTERN =
  /https?:\/\/[A-Za-z0-9](?:[\w\-.~:/?#[\]@!$&'()*+,;=%]*[\w\-~/#&=+%])?/g;

/** お知らせの本文（プレーンテキスト）を、文字と URL に、並んでいる順に分ける */
export function splitAnnouncementBody(body: string): AnnouncementBodyPart[] {
  const parts: AnnouncementBodyPart[] = [];
  let end = 0;
  for (const match of body.matchAll(URL_PATTERN)) {
    if (match.index > end) {
      parts.push({ type: "text", value: body.slice(end, match.index) });
    }
    parts.push({ type: "url", value: match[0] });
    end = match.index + match[0].length;
  }
  if (end < body.length) {
    parts.push({ type: "text", value: body.slice(end) });
  }
  return parts;
}

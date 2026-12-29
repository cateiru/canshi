/**
 * レート制限（#704）の数え方。共有の資源（D1・R2・保存容量・外部への送信など）を、短い時間に
 * 使い切られないようにする。
 *
 * 数は Cloudflare の Workers Rate Limiting（`wrangler.toml` の `[[ratelimits]]`）で数える。
 * 上限（`limit`）と期間（`period`）はバインディングごとに `wrangler.toml` に書き、ここでは
 * どのバインディングで・何ごとに数えるかを決める。数は Cloudflare のロケーションごとのおおよその値で、
 * 厳密な上限ではない（短時間の大量のリクエストを止めるためのもの）。
 *
 * - 未ログインで呼べる経路（DCR・OAuth のトークン・ログイン）は、送信元の IP アドレスごとに数える
 * - ログインしてから使う経路は、ユーザーごとに数える。同じ IP アドレスを使う人（家族・携帯の回線など）を
 *   巻き込まないようにするため
 */

/** `wrangler.toml` の `[[ratelimits]]` の名前 */
export type RateLimitBindingName = {
  [Name in keyof Env]-?: Env[Name] extends RateLimit ? Name : never;
}[keyof Env];

/**
 * 数える単位（スコープ）と、数えるバインディング。同じバインディングを使うスコープも、
 * 数はスコープごとに分ける（キーにスコープを含める）
 */
export const RATE_LIMIT_BINDINGS = {
  /** DCR（`POST /oauth/register`）。IP アドレスごと */
  "oauth-register": "OAUTH_REGISTER_RATE_LIMITER",
  /** OAuth のトークン（`/oauth/token`）。IP アドレスごと */
  "oauth-token": "AUTH_RATE_LIMITER",
  /** OAuth の同意画面（`/oauth/authorize`）。IP アドレスごと */
  "oauth-authorize": "AUTH_RATE_LIMITER",
  /** 同意画面に表示する内容（`/oauth/consent`）。IP アドレスごと */
  "oauth-consent": "AUTH_RATE_LIMITER",
  /** ログイン（`/login/start`・`/login/app`・`/login/callback`）。IP アドレスごと */
  login: "AUTH_RATE_LIMITER",
  /** スマホアプリのログインのコードの交換（`/api/app/login/token`）。IP アドレスごと */
  "app-login-token": "AUTH_RATE_LIMITER",
  /** 写真・動画のアップロード（画面・AI との接続・API）。ユーザーごと。大きさで重みを付ける */
  "media-upload": "MEDIA_UPLOAD_RATE_LIMITER",
  /** AI との接続（`/mcp`）。ユーザーごと */
  mcp: "EXTERNAL_ACCESS_RATE_LIMITER",
  /** API（`/api/v1`・`/api/v2`）。ユーザーごと */
  api: "EXTERNAL_ACCESS_RATE_LIMITER",
  /**
   * カレンダーの購読 URL（`/calendar/<トークン>.ics`）。URL のユーザーごと。Google カレンダーなどは
   * 多くの人の URL を同じ IP アドレスから読むため、IP アドレスでは数えない
   */
  "calendar-feed": "EXTERNAL_ACCESS_RATE_LIMITER",
  /** Web の画面とスマホアプリから使う GraphQL（`/api/app/graphql`）。ユーザーごと */
  "app-graphql": "APP_API_RATE_LIMITER",
  /** API トークンの発行。ユーザーごと */
  "api-token-issue": "ACTION_RATE_LIMITER",
  /** カレンダーの購読 URL の発行・作り直し。ユーザーごと */
  "calendar-feed-issue": "ACTION_RATE_LIMITER",
  /** 家への招待 URL の発行。ユーザーごと */
  "invitation-issue": "ACTION_RATE_LIMITER",
  /** 通知（Web Push）の登録。ユーザーごと */
  "push-subscribe": "ACTION_RATE_LIMITER",
  /** テスト通知の予約。ユーザーごと */
  "test-push": "ACTION_RATE_LIMITER",
  /** テストメールの予約。ユーザーごと */
  "test-email": "ACTION_RATE_LIMITER",
  /** 記録の出力の依頼。ユーザーごと */
  "record-export": "ACTION_RATE_LIMITER",
  /** お問い合わせとその続きの送信。ユーザーごと */
  "inquiry-send": "ACTION_RATE_LIMITER",
} as const satisfies Record<string, RateLimitBindingName>;

export type RateLimitScope = keyof typeof RATE_LIMIT_BINDINGS;

/**
 * 数が戻るまでの秒数。`wrangler.toml` の `period` と揃える（すべて 60 秒）。
 * 制限したときの応答の `Retry-After` に使う
 */
export const RATE_LIMIT_PERIOD_SECONDS = 60;

/** 制限したときに、画面・AI・API の利用者に返すメッセージ */
export const RATE_LIMITED_MESSAGE =
  "短い時間に操作が集中しています。1 分ほど待ってから、もう一度お試しください";

/** 何ごとに数えるか。ログイン中のユーザーか、送信元の IP アドレス */
export type RateLimitSubject = { userId: string } | { ip: string | null };

/** バインディングに渡すキー。スコープと、数える相手を含める */
export function rateLimitKey(
  scope: RateLimitScope,
  subject: RateLimitSubject,
): string {
  return "userId" in subject
    ? `${scope}:user:${subject.userId}`
    : `${scope}:ip:${normalizeIpAddress(subject.ip)}`;
}

/**
 * IP アドレスを、数える単位にそろえる。IPv6 は 1 つの回線に /64 がまるごと割り当てられることが多く、
 * アドレスを変えながら送れば制限を逃れられるため、先頭の 64 ビット（/64）でまとめる。
 * IPv4 射影アドレス（`::ffff:192.0.2.1`）は IPv4 として扱う。
 * 送信元が分からない（`CF-Connecting-IP` がない）ときや、読めない値は、それぞれ 1 つにまとめる
 */
export function normalizeIpAddress(ip: string | null): string {
  const value = ip?.trim().toLowerCase();
  if (!value) {
    return "unknown";
  }
  if (!value.includes(":")) {
    return value;
  }
  const mapped = value.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) {
    return mapped[1];
  }
  const groups = expandIpv6(value);
  return groups ? `${groups.slice(0, 4).join(":")}::/64` : value;
}

/** IPv6 のアドレスを、省略のない 8 つのグループ（先頭の 0 を除いた 16 進数）にする */
function expandIpv6(address: string): string[] | null {
  // ゾーン ID（`fe80::1%eth0`）は数える単位に関係しないため除く
  const [withoutZone] = address.split("%");
  const halves = withoutZone.split("::");
  if (halves.length > 2) {
    return null;
  }
  const toGroups = (part: string) => (part === "" ? [] : part.split(":"));
  const head = toGroups(halves[0]);
  const tail = halves.length === 2 ? toGroups(halves[1]) : [];
  // 末尾に IPv4 の形で書いた 32 ビットは、2 つのグループとして数える
  const last = tail.length > 0 ? tail : head;
  if (last.at(-1)?.includes(".")) {
    last.splice(-1, 1, "0", "0");
  }
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) {
    return null;
  }
  const groups = [...head, ...Array<string>(missing).fill("0"), ...tail];
  if (!groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) {
    return null;
  }
  return groups.map((group) => Number.parseInt(group, 16).toString(16));
}

/**
 * 写真・動画のアップロード 1 回の重み。保存容量を短い時間に使い切られないよう、件数だけでなく
 * 大きさも数える（5 MiB ごとに 1。小さいファイルも 1 と数える）。
 * `MEDIA_UPLOAD_RATE_LIMITER` の上限（1 分に 100）では、スマートフォンの写真（数 MB）なら 1 分に 100 枚、
 * 100 MB の動画なら 1 分に 5 本まで
 */
export const MEDIA_UPLOAD_COST_UNIT_BYTES = 5 * 1024 * 1024;

export function mediaUploadCost(sizeBytes: number): number {
  return Math.max(1, Math.ceil(sizeBytes / MEDIA_UPLOAD_COST_UNIT_BYTES));
}

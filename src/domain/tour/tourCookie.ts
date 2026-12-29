import {
  parseTourPosition,
  TOUR_WELCOME,
  TOUR_WELCOME_INVITED,
  type TourCookieState,
} from "./tour";

/*
 * ガイドの状態を保存する Cookie。ログインしたときにサーバーが付け、その後はブラウザが読み書きする
 */

/** ガイドの状態を保存する Cookie の名前。Cookie がなければガイドは表示しない */
export const TOUR_COOKIE_NAME = "canshi-guide";

/**
 * Cookie の属性。サーバーとブラウザの両方が使うため、`HttpOnly` にしない。
 * 途中のまま放置されたガイドは、30 日で表示をやめる（Safari は、ブラウザが書いた Cookie を 7 日で消す）
 */
export const TOUR_COOKIE_OPTIONS = {
  path: "/",
  sameSite: "lax",
  maxAge: 30 * 24 * 60 * 60,
} as const;

/** Cookie の値。ガイドをはじめたユーザーの ID と、ガイドの位置（またはウェルカムモーダル）をつなげる */
export function encodeTourCookie(userId: string, state: TourCookieState) {
  return `${userId}:${state}`;
}

/**
 * Cookie の値から、ログイン中のユーザーのガイドの状態を読む。別のユーザーの Cookie・知らない値は
 * null（ガイドもウェルカムモーダルも表示しない）
 */
export function parseTourCookie(
  value: unknown,
  userId: string,
): TourCookieState | null {
  if (typeof value !== "string") {
    return null;
  }
  const separator = value.lastIndexOf(":");
  if (separator === -1 || value.slice(0, separator) !== userId) {
    return null;
  }
  const state = value.slice(separator + 1);
  return state === TOUR_WELCOME || state === TOUR_WELCOME_INVITED
    ? state
    : parseTourPosition(state);
}

/** `document.cookie` に書く値。`value` が null なら Cookie を消す */
export function serializeTourCookie(value: string | null): string {
  const { path, maxAge } = TOUR_COOKIE_OPTIONS;
  return `${TOUR_COOKIE_NAME}=${encodeURIComponent(value ?? "")}; Path=${path}; Max-Age=${value === null ? 0 : maxAge}; SameSite=Lax`;
}

/** 前の版が付けた、ブラウザから読めない（`HttpOnly`）ガイドの Cookie の名前 */
const OLD_TOUR_COOKIE_NAME = "canshi-tour";

/**
 * 前の版の Cookie（`read` で名前から値を読む）があれば、今の名前へ移す `Set-Cookie` の値を返す。
 * 前の版の Cookie は 30 日で消えるため、この版を公開してから 30 日経ったら、この処理は消してよい
 */
export function migratedTourCookies(
  read: (name: string) => string | undefined,
): string[] {
  const old = read(OLD_TOUR_COOKIE_NAME);
  if (old === undefined) {
    return [];
  }
  return [
    ...(read(TOUR_COOKIE_NAME) === undefined ? [serializeTourCookie(old)] : []),
    `${OLD_TOUR_COOKIE_NAME}=; Path=/; Max-Age=0`,
  ];
}

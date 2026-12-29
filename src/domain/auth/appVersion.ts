/*
 * スマホアプリの版（#967）。アプリは、すべてのリクエストに `CANSHI/1.2.3 (iPhone; iOS 26.1)` の形の
 * User-Agent を付ける
 */

/** 対応する最低の版を返すパス。ログインしていなくても読める */
export const APP_COMPATIBILITY_PATH = "/api/app/compatibility";

/**
 * 対応する最低の版。アプリは、自分の版がこれより古ければ、更新するまで使えないようにする。
 * GraphQL の互換性をどうしても保てない変更をするときだけ上げる。`0.0.0` は、すべての版に対応していることを表す
 */
export const MINIMUM_APP_VERSIONS = {
  ios: "0.0.0",
  android: "0.0.0",
} as const;

/** スマホアプリの User-Agent か。版が読めないもの（`CANSHI/dev` など）も含む */
export function isAppUserAgent(userAgent: string | null): userAgent is string {
  return userAgent?.startsWith("CANSHI/") ?? false;
}

"use client";

import { SITE_ORIGIN } from "./siteOrigin";
import { useIsHydrated } from "./useIsHydrated";

/**
 * 今開いているサイトのオリジン。HTML には本番のもの（`SITE_ORIGIN`）を書き、ブラウザで動き出してから、
 * プレビュー・手元の環境ではそのホストのものに替える
 */
export function useSiteOrigin(): string {
  return useIsHydrated() ? window.location.origin : SITE_ORIGIN;
}

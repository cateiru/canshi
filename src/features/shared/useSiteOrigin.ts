"use client";

import { useSyncExternalStore } from "react";
import { SITE_ORIGIN } from "./siteOrigin";

const subscribeNothing = () => () => {};

/**
 * 今開いているサイトのオリジン。HTML には本番のもの（`SITE_ORIGIN`）を書き、ブラウザで動き出してから、
 * プレビュー・手元の環境ではそのホストのものに替える
 */
export function useSiteOrigin(): string {
  return useSyncExternalStore(
    subscribeNothing,
    () => window.location.origin,
    () => SITE_ORIGIN,
  );
}

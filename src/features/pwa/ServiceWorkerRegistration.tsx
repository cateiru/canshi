"use client";

import { useEffect } from "react";

/**
 * 本番ビルドでのみ登録する。開発サーバーでは、書き換えたページの代わりに古いオフラインページが出るなど、
 * 画面の確認の妨げになるため
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      return;
    }
    if (!("serviceWorker" in navigator)) {
      return;
    }

    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  }, []);

  return null;
}

"use client";

import { type ReactNode, useEffect, useState } from "react";
import {
  LOGIN_OPTIONS_PATH,
  type LoginOptions,
} from "@/features/auth/domain/loginOptions";
import { notFound } from "@/features/navigation/router";

/** 手元の開発サーバーでは、読むのを待たずに出す */
const isDevelopment = process.env.NODE_ENV !== "production";

/**
 * 開発用のページ（`/dev/*`）の共通のレイアウト。手元の開発サーバーと Worker Previews でだけ表示し、本番では
 * 404 の表示にする（`isDevPagesEnabled`）。プレビューと本番は同じ形でビルドし、画面はどの環境で動いているかを
 * 知らないため、サーバーから読む
 */
export default function DevLayout({ children }: { children: ReactNode }) {
  const [isEnabled, setIsEnabled] = useState<boolean | null>(
    isDevelopment || null,
  );

  useEffect(() => {
    if (isDevelopment) {
      return;
    }
    const controller = new AbortController();
    fetch(LOGIN_OPTIONS_PATH, { signal: controller.signal })
      .then((response) => response.json() as Promise<LoginOptions>)
      .then(
        ({ devPages }) => setIsEnabled(devPages),
        () => {
          if (!controller.signal.aborted) {
            setIsEnabled(false);
          }
        },
      );
    return () => controller.abort();
  }, []);

  if (isEnabled === null) {
    return <span aria-busy="true" />;
  }
  return isEnabled ? children : notFound();
}

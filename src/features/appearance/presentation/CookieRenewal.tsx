"use client";

import { useEffect } from "react";
import { useViewer } from "@/features/auth/presentation/ViewerProvider";
import { notifyTourCookieChange } from "@/features/tour/presentation/tourState";
import { renewCookies } from "./renewCookies";

/**
 * ページを開いたときに、見た目の設定とガイドの Cookie を、必要なら付け直してもらう（レイアウトに置く）。
 * ヘルプ・規約を見ただけの人に Cookie を付けないよう、ログインしているときだけにする
 */
export function CookieRenewal() {
  const isLoggedIn = useViewer().viewer !== null;

  useEffect(() => {
    if (!isLoggedIn) {
      return;
    }
    renewCookies().then(
      (isRenewed) => {
        if (isRenewed) {
          notifyTourCookieChange();
        }
      },
      // 通信に失敗しても今の表示は変わらず、次にページを開いたときに頼み直すため、知らせない
      () => {},
    );
  }, [isLoggedIn]);

  return null;
}

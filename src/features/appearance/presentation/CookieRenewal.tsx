"use client";

import { useEffect } from "react";
import { useViewer } from "@/features/auth/presentation/ViewerProvider";
import { usePathname } from "@/features/navigation/router";
import { notifyTourCookieChange } from "@/features/tour/presentation/tourState";
import { renewCookies } from "./renewCookies";

const APPEARANCE_SETTINGS_PATH = "/settings/appearance";

/**
 * ページを開いたときに、見た目の設定とガイドの Cookie を、必要なら付け直してもらう（レイアウトに置く）。
 * ヘルプ・規約を見ただけの人に Cookie を付けないよう、ログインしているときと、見た目設定の画面を開いたときだけにする。
 * 見た目設定は、ログインしていなくても使える。前の版の Cookie が残っていると、変えた設定を保存できない
 */
export function CookieRenewal() {
  const isLoggedIn = useViewer().viewer !== null;
  const isEnabled = usePathname() === APPEARANCE_SETTINGS_PATH || isLoggedIn;

  useEffect(() => {
    if (!isEnabled) {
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
  }, [isEnabled]);

  return null;
}

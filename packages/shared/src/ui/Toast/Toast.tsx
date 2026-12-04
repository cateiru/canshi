"use client";

import {
  UNSTABLE_Toast as AriaToast,
  Button,
  Text,
  UNSTABLE_ToastContent as ToastContent,
  type ToastOptions,
  UNSTABLE_ToastQueue as ToastQueue,
  UNSTABLE_ToastRegion as ToastRegion,
} from "react-aria-components";
import { flushSync } from "react-dom";
import styles from "./Toast.module.css";
import "./toastTransition.css";

export type ToastColor = "info" | "success" | "warning" | "error";

export type ToastContentValue = {
  title: string;
  color?: ToastColor;
};

/** トーストの出し入れの View Transition に付ける種類（toastTransition.css で、ページ全体の扱いを変える） */
const TOAST_TRANSITION_TYPE = "toast";

/** トーストの要素に付ける view-transition-class（toastTransition.css で、出し入れの動きを付ける） */
const TOAST_TRANSITION_CLASS = "canshi-toast";

/**
 * トーストの出し入れを動かせるかどうか。動かせないときは、すぐに表示を切り替える
 */
function canAnimateToast(): boolean {
  if (
    typeof document === "undefined" ||
    typeof document.startViewTransition !== "function"
  ) {
    return false;
  }
  // 種類を付けられない古いブラウザでは、出し入れのあいだページ全体がクロスフェードし、
  // 操作も受け付けなくなるため、動かさない
  if (
    typeof ViewTransition === "undefined" ||
    !("types" in ViewTransition.prototype)
  ) {
    return false;
  }
  // ほかの View Transition（カレンダーの月送りなど）の途中で始めると、そちらが打ち切られる
  const { activeViewTransition } = document as {
    activeViewTransition?: ViewTransition | null;
  };
  if (activeViewTransition) {
    return false;
  }
  return !(
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

/**
 * トーストの追加・削除による表示の切り替えを View Transition で包み、出るときは画面の下から
 * 滑り込ませ、消えるときはフェードアウトさせる（動きは toastTransition.css）。
 * react-aria の ToastQueue の wrapUpdate に渡す
 */
function wrapToastUpdate(update: () => void) {
  if (!canAnimateToast()) {
    update();
    return;
  }
  try {
    document.startViewTransition({
      // 切り替えたあとの見た目を撮れるよう、React の描画をこの中で終わらせる
      update: () => flushSync(update),
      types: [TOAST_TRANSITION_TYPE],
    });
  } catch {
    update();
  }
}

export const toastQueue = new ToastQueue<ToastContentValue>({
  maxVisibleToasts: 5,
  wrapUpdate: wrapToastUpdate,
});

export function addToast(content: ToastContentValue, options?: ToastOptions) {
  return toastQueue.add(content, { timeout: 5000, ...options });
}

/**
 * アプリ全体で 1 つだけマウントする、トースト通知の表示領域。
 */
export function ToastRegionRoot() {
  return (
    <ToastRegion queue={toastQueue} className={styles.region}>
      {({ toast }) => (
        <AriaToast
          toast={toast}
          className={`${styles.toast} ${styles[toast.content.color ?? "info"]}`}
          // トーストごとに別の名前を付け、出し入れのときにそれぞれを動かす
          style={{
            viewTransitionName: toast.key,
            viewTransitionClass: TOAST_TRANSITION_CLASS,
          }}
        >
          <ToastContent className={styles.content}>
            <Text slot="title">{toast.content.title}</Text>
          </ToastContent>
          <Button slot="close" className={styles.close} aria-label="閉じる">
            ×
          </Button>
        </AriaToast>
      )}
    </ToastRegion>
  );
}

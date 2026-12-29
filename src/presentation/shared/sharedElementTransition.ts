import type { ViewTransitionProps } from "react";
import { PAGE_NAVIGATION_TYPE } from "@/presentation/navigation/pageCrossfade";

export type SharedElementTransition = Pick<
  ViewTransitionProps,
  "name" | "share" | "default"
>;

/**
 * ページの移動で、前のページの要素を、移った先の同じ名前の要素の位置まで動かす ViewTransition の props。
 * 両方のページで同じ name を渡す。name は 1 つのページの中で重ならないようにする。
 * それ以外の遷移（ブラウザの戻る・進む、絞り込み・ページ送りなど）では動かさない。
 * 動きは src/styles/globals.css の ::view-transition-*(.shared-element) で決める
 */
export function sharedElementTransition(name: string): SharedElementTransition {
  return {
    name,
    share: { [PAGE_NAVIGATION_TYPE]: "shared-element", default: "none" },
    default: "none",
  };
}

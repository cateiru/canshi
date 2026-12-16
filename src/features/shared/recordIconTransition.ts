import type { ViewTransitionProps } from "react";

/** 猫のページの記録の種類。記録のページのパス（`/cats/<catId>/<RecordPage>`）と同じ文字列 */
export type RecordPage =
  | "timeline"
  | "feeding-records"
  | "poop-records"
  | "weight-records"
  | "vomit-records"
  | "water-records"
  | "shampoo-records"
  | "brushing-records"
  | "cleaning"
  | "symptoms"
  | "medications"
  | "hospital-visits"
  | "expenses"
  | "memo-records";

/**
 * 猫の詳細の記録の導線と、移った先の記録のページの見出しで、同じアイコンに渡す ViewTransition の props。
 * 同じ名前のアイコンがページの移動で入れ替わるとき、前の位置から新しい位置まで動かす。
 * それ以外の遷移（絞り込み・ページ送りなど）では動かさない。
 * 動きは src/styles/globals.css の ::view-transition-*(.record-icon) で決める
 */
export function recordIconTransition(
  page: RecordPage,
): Pick<ViewTransitionProps, "name" | "share" | "default"> {
  return {
    name: `record-icon-${page}`,
    share: "record-icon",
    default: "none",
  };
}

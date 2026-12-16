import {
  type SharedElementTransition,
  sharedElementTransition,
} from "./sharedElementTransition";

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
 * 猫の詳細の記録の導線と記録のページの見出しのあいだで、アイコンを動かす ViewTransition の props
 */
export function recordIconTransition(
  page: RecordPage,
): SharedElementTransition {
  return sharedElementTransition(`record-icon-${page}`);
}

import type { LocalDate } from "@/domain/notifications/rules/localDate";
import type { HighlightGroup } from "./highlight";

/*
 * ハイライトのまとまりの名前と、文とグラフで使う数と日付の表し方
 */

/** すべてを見るページの見出し */
export const HIGHLIGHT_GROUP_LABEL: Record<HighlightGroup, string> = {
  attention: "気にしておきたいこと",
  difference: "いつもとの違い",
  habit: "習慣と傾向",
  milestone: "節目と予定",
};

const NUMBER_FORMATTER = new Intl.NumberFormat("ja-JP");

/** 数に単位を付ける。「82日」「1,073日」「3回」など */
export function formatCount(count: number, unit: string): string {
  return `${NUMBER_FORMATTER.format(count)}${unit}`;
}

/** 「11月8日」 */
export function formatMonthDay({ month, day }: LocalDate): string {
  return `${month}月${day}日`;
}

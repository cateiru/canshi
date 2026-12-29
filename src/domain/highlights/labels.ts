import type { LocalDate } from "@/domain/notifications/rules/localDate";

/*
 * ハイライトの文とグラフで使う、数と日付の表し方
 */

const NUMBER_FORMATTER = new Intl.NumberFormat("ja-JP");

/** 数に単位を付ける。「82日」「1,073日」「3回」など */
export function formatCount(count: number, unit: string): string {
  return `${NUMBER_FORMATTER.format(count)}${unit}`;
}

/** 「11月8日」 */
export function formatMonthDay({ month, day }: LocalDate): string {
  return `${month}月${day}日`;
}

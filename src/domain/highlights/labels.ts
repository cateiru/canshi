import {
  type LocalDate,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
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

/** 割合（%）を「9割」と表す。95% 以上は「10割」になるため「ほとんど」にする */
export function formatTenths(percent: number): string {
  const tenths = Math.round(percent / 10);
  return tenths >= 10 ? "ほとんど" : `${tenths}割`;
}

const MINUTES_PER_DAY = 24 * 60;

/** 時刻の前に付ける呼び方と、その始まりの時 */
const TIMES_OF_DAY = [
  { from: 0, name: "夜中" },
  { from: 4, name: "朝" },
  { from: 11, name: "昼" },
  { from: 16, name: "夕方" },
  { from: 18, name: "夜" },
];

/** 時刻（0 時からの分数）を 30 分刻みに丸めて、「朝7時ごろ」「夜7時半ごろ」と表す */
export function formatAroundTime(minutes: number): string {
  const rounded = (Math.round(minutes / 30) * 30) % MINUTES_PER_DAY;
  const hour = Math.floor(rounded / 60);
  const name = TIMES_OF_DAY.findLast(({ from }) => hour >= from)?.name;
  return `${name}${hour > 12 ? hour - 12 : hour}時${rounded % 60 === 0 ? "" : "半"}ごろ`;
}

/** 「11月8日」 */
export function formatMonthDay({ month, day }: LocalDate): string {
  return `${month}月${day}日`;
}

const WEEKDAY_LABELS = ["日", "月", "火", "水", "木", "金", "土"];

/** 「月」「火」など */
export function formatWeekday(day: LocalDate): string {
  return WEEKDAY_LABELS[localDateToUtcMidnight(day).getUTCDay()];
}

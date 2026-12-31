import {
  type LocalDate,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { isSameMonth } from "./calculations";

/*
 * ハイライトの文とグラフで使う、数と日付の表し方
 */

const NUMBER_FORMATTER = new Intl.NumberFormat("ja-JP");

/** 数に単位を付ける。「82日」「1,073日」「3回」など */
export function formatCount(count: number, unit: string): string {
  return `${NUMBER_FORMATTER.format(count)}${unit}`;
}

/** その日までの日数を「あと3日」と表す。当日は「きょう」にする */
export function formatRestDays(restDays: number): string {
  return restDays === 0 ? "きょう" : `あと${formatCount(restDays, "日")}`;
}

/** 「95ml」。小数は四捨五入する */
export function formatMilliliters(milliliters: number): string {
  return formatCount(Math.round(milliliters), "ml");
}

/** 体重を「4.20kg」と表す。体重の記録の一覧と同じく、小数は 2 桁にそろえる */
export function formatKilograms(grams: number): string {
  return `${(grams / 1000).toFixed(2)}kg`;
}

const GRAPHEME_SEGMENTER = new Intl.Segmenter("ja", {
  granularity: "grapheme",
});

/** 長い文章のはじめの `maxLength` 文字だけを残し、「…」を付ける。絵文字を途中で切らないよう、見た目の 1 文字ずつ数える */
export function truncateText(text: string, maxLength: number): string {
  const characters = Array.from(
    GRAPHEME_SEGMENTER.segment(text),
    ({ segment }) => segment,
  );
  return characters.length > maxLength
    ? `${characters.slice(0, maxLength).join("")}…`
    : text;
}

/** 名前を「」で囲む。いくつもあれば「「目薬」「整腸剤」」と並べ、同じ名前は 1 つにまとめる */
export function quoteNames(items: readonly { name: string }[]): string {
  return [...new Set(items.map(({ name }) => `「${name}」`))].join("");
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
  const { name, time } = roundTime(minutes);
  return `${name}${time}ごろ`;
}

/**
 * 時間帯を 30 分刻みに丸めて、「朝9時から10時ごろ」と表す。終わりの呼び方は、始まりと違うときだけ付ける
 * （「朝10時から昼12時ごろ」）。丸めて同じ時刻になれば「朝9時ごろ」にする
 */
export function formatAroundTimeRange(from: number, to: number): string {
  const start = roundTime(from);
  const end = roundTime(to);
  if (start.name === end.name && start.time === end.time) {
    return formatAroundTime(from);
  }
  return `${start.name}${start.time}から${start.name === end.name ? "" : end.name}${end.time}ごろ`;
}

function roundTime(minutes: number) {
  const rounded = (Math.round(minutes / 30) * 30) % MINUTES_PER_DAY;
  const hour = Math.floor(rounded / 60);
  return {
    name: TIMES_OF_DAY.findLast(({ from }) => hour >= from)?.name,
    time: `${hour > 12 ? hour - 12 : hour}時${rounded % 60 === 0 ? "" : "半"}`,
  };
}

/** 記録の時刻を、早い順に重複なしで並べる（HH:MM）。時刻の線に使う */
export function formatClockTimes(ats: readonly Date[]): string[] {
  return [...new Set(ats.map((at) => at.toISOString().slice(11, 16)))].sort();
}

/** 「11月8日」 */
export function formatMonthDay({ month, day }: LocalDate): string {
  return `${month}月${day}日`;
}

/** 「2025年12月22日」 */
export function formatYearMonthDay(day: LocalDate): string {
  return `${day.year}年${formatMonthDay(day)}`;
}

/** 違う 2 つの日を「10月4日から10日」と表す。月をまたぐときは「9月28日から10月4日」にする */
export function formatMonthDayRange(from: LocalDate, to: LocalDate): string {
  const end = isSameMonth(from, to) ? `${to.day}日` : formatMonthDay(to);
  return `${formatMonthDay(from)}から${end}`;
}

const WEEKDAY_LABELS = ["日", "月", "火", "水", "木", "金", "土"];

/** 「月」「火」など */
export function formatWeekday(day: LocalDate): string {
  return WEEKDAY_LABELS[localDateToUtcMidnight(day).getUTCDay()];
}

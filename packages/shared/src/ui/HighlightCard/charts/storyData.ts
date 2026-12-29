import type { ColumnChartProps } from "./ColumnChart";
import type { LineChartProps } from "./LineChart";
import type { HighlightChartDay, HighlightChartValue } from "./types";

const withUnit = (value: number, unit: string) =>
  `${value.toLocaleString("ja-JP")}${unit}`;

export const value = (
  label: string,
  value: number,
  unit: string,
): HighlightChartValue => ({
  label,
  value,
  valueText: withUnit(value, unit),
  isEmphasized: false,
});

export const emphasized = (
  ...args: Parameters<typeof value>
): HighlightChartValue => ({ ...value(...args), isEmphasized: true });

/** 名前と値の組から、縦棒を作る。`emphasizedLabel` の棒だけを強調する */
export const columns = (
  values: Record<string, number | null>,
  emphasizedLabel: string,
  unit = "",
): ColumnChartProps["columns"] =>
  Object.entries(values).map(([label, value]) => ({
    label,
    value,
    valueText: value === null ? null : withUnit(value, unit),
    isEmphasized: label === emphasizedLabel,
  }));

/** 1 月からの値を、`columns` に渡す形にする */
export const months = (values: (number | null)[]) =>
  Object.fromEntries(values.map((value, index) => [`${index + 1}月`, value]));

/** `from` から `count` 日分を並べ、`isMarked` に当てはまる日（はじめの日が 0）に印を付ける */
export const days = (
  from: string,
  count: number,
  isMarked: (index: number) => boolean,
): HighlightChartDay[] =>
  Array.from({ length: count }, (_, index) => {
    const date = new Date(from);
    date.setUTCDate(date.getUTCDate() + index);
    return {
      date: date.toISOString().slice(0, 10),
      isMarked: isMarked(index),
    };
  });

/** 日付と値の組から、折れ線の点を作る */
export const points = (
  values: Record<string, number>,
  toText = (value: number) => value.toFixed(2),
): LineChartProps["lines"][number]["points"] =>
  Object.entries(values).map(([date, value]) => ({
    date,
    value,
    valueText: toText(value),
  }));

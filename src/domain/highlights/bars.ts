import type { HighlightChartValue } from "./charts";
import { formatCount } from "./labels";

/*
 * 回数・日数を表す、横棒や割合の帯の 1 本
 */

export function countBar(
  label: string,
  count: number,
  isEmphasized: boolean,
): HighlightChartValue {
  return unitBar(label, count, "回", isEmphasized);
}

export function daysBar(
  label: string,
  days: number,
  isEmphasized: boolean,
): HighlightChartValue {
  return unitBar(label, days, "日", isEmphasized);
}

function unitBar(
  label: string,
  value: number,
  unit: string,
  isEmphasized: boolean,
): HighlightChartValue {
  return { label, value, valueText: formatCount(value, unit), isEmphasized };
}

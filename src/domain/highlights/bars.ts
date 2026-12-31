import type { HighlightChartValue, HighlightComparisonChart } from "./charts";
import { formatCount } from "./labels";

/*
 * 回数・日数を表す、横棒や割合の帯の 1 本と、2 つの値を比べる横棒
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

/** 2 つの値を比べる、1 組の横棒。先に渡したほうを強調する */
export function pairComparisonChart(
  [label, value]: [label: string, value: number],
  [baseLabel, base]: [label: string, value: number],
  format: (value: number) => string,
): HighlightComparisonChart {
  return {
    type: "comparison",
    groups: [
      {
        title: null,
        bars: [
          { label, value, valueText: format(value), isEmphasized: true },
          {
            label: baseLabel,
            value: base,
            valueText: format(base),
            isEmphasized: false,
          },
        ],
      },
    ],
    note: null,
  };
}

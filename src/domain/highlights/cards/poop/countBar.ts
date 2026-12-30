import type { HighlightChartValue } from "../../charts";
import { formatCount } from "../../labels";

/** うんちの回数を表す、横棒・帯の 1 本 */
export function countBar(
  label: string,
  count: number,
  isEmphasized: boolean,
): HighlightChartValue {
  return {
    label,
    value: count,
    valueText: formatCount(count, "回"),
    isEmphasized,
  };
}

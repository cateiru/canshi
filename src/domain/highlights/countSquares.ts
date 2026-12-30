import type { HighlightCountChart } from "./charts";

/** 四角を並べる数の上限 */
const MAX_SQUARES = 42;

/** 回数の四角。読み取れないほど多ければ、文だけにするため null */
export function countSquaresChart(
  filledCount: number,
  outlinedCount: number,
  note: string,
): HighlightCountChart | null {
  return filledCount + outlinedCount > MAX_SQUARES
    ? null
    : { type: "count", filledCount, outlinedCount, note };
}

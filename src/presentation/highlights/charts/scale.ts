/** 棒の長さ。いちばん大きい値を 100% にする。すべて 0 なら 0% */
export function toPercent(value: number, max: number): string {
  return `${max > 0 ? Math.min(Math.max(value / max, 0), 1) * 100 : 0}%`;
}

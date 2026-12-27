/** ほかの記録から通院の記録を選ぶとき・関連する通院の記録を表示するときの名前 */
export function hospitalVisitOptionLabel({
  visitedDate,
  reason,
}: {
  visitedDate: string;
  reason: string;
}): string {
  return `${visitedDate} ${reason}`;
}

// 通院日カレンダーの色の濃淡（通院回数が多いほど濃い）。
// Chart 側の凡例スウォッチと Canvas 側の colors で共有する
export const CALENDAR_COLORS = [
  "color-mix(in srgb, var(--color-accent) 25%, var(--color-bg))",
  "color-mix(in srgb, var(--color-accent) 50%, var(--color-bg))",
  "color-mix(in srgb, var(--color-accent) 75%, var(--color-bg))",
  "var(--color-accent)",
];

/** 呼び方と、その始まりの時刻。「夜ごはん」は、翌日の「朝ごはん」の前まで続く */
const MEAL_NAMES = [
  { from: "04:00", name: "朝" },
  { from: "11:00", name: "昼" },
  { from: "16:00", name: "夜" },
];

/**
 * 時刻（HH:MM）から決める、ごはんの呼び方。「ごはんの時間」には名前がないため。
 * `times` には、家のごはんの時間をすべて渡す。同じ呼び方の時間がほかにもあるときは、どれのことか
 * わかるよう「21:00のごはん」と時刻で呼ぶ
 */
export function mealNameOf(time: string, times: readonly string[]): string {
  const label = mealLabelOf(time, times);
  return label === time ? `${time}のごはん` : `${label}ごはん`;
}

/** グラフの内訳のような狭いところに書く、短い呼び方。「朝」「21:00」など。決め方は `mealNameOf` と同じ */
export function mealLabelOf(time: string, times: readonly string[]): string {
  const name = nameOf(time);
  const isShared = times.some(
    (other) => other !== time && nameOf(other) === name,
  );
  return isShared ? time : name;
}

function nameOf(time: string): string {
  return MEAL_NAMES.findLast(({ from }) => time >= from)?.name ?? "夜";
}

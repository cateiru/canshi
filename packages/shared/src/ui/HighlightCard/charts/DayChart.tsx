import { AxisLabels } from "./AxisLabels";
import styles from "./DayChart.module.css";
import type { HighlightChartDay } from "./types";

/** 1 日を 1 本で描く日数の上限。これより多いと、幅 320px で棒とすき間を見分けられない */
const MAX_SINGLE_DAY_BARS = 50;
/** 上限を超えたときに、1 本にまとめる日数 */
const DAYS_PER_BAR = 10;

export type DayChartProps = {
  /** 期間の日をすべて並べる */
  days: HighlightChartDay[];
  startLabel: string;
  endLabel: string;
  /** 印のある日の下に添える文字 */
  markedLabel: string | null;
};

/**
 * 日ごとの帯。日数が多いときは、10 日ずつを 1 本にまとめる。印のある日の文字は、両端の文字と重なるときに優先する。
 * 両端の文字は期間の目盛りで、期間はカードの文で読めるため、読み上げの対象から外す
 */
export function DayChart({
  days,
  startLabel,
  endLabel,
  markedLabel,
}: DayChartProps) {
  const position = markedLabel ? markedPosition(days) : null;
  return (
    <div>
      <div className={styles.bars} aria-hidden="true">
        {toBars(days).map(({ from, dayCount, isMarked }) => (
          <span
            key={from}
            className={styles.bar}
            data-marked={isMarked}
            style={{ flexGrow: dayCount }}
          />
        ))}
      </div>
      <AxisLabels
        start={startLabel}
        end={endLabel}
        middle={
          markedLabel && position !== null
            ? { text: markedLabel, position }
            : null
        }
        priority="middle"
        hidesEnds
      />
    </div>
  );
}

/** 日を棒にまとめる。まとめた中に 1 日でも印があれば、見落とさないよう棒にも印を付ける */
function toBars(days: HighlightChartDay[]) {
  const daysPerBar = days.length > MAX_SINGLE_DAY_BARS ? DAYS_PER_BAR : 1;
  return Array.from(
    { length: Math.ceil(days.length / daysPerBar) },
    (_, index) => {
      const group = days.slice(index * daysPerBar, (index + 1) * daysPerBar);
      return {
        from: group[0].date,
        // 端数の残る最後の棒は、その日数の分だけの幅にする
        dayCount: group.length,
        isMarked: group.some(({ isMarked }) => isMarked),
      };
    },
  );
}

/**
 * 印のある日の文字を置く位置。印が続くときは真ん中に置く。最後の日まで続いているときは、
 * 「12月10日から」のように始まりを表すため、始まった日に置く
 */
function markedPosition(days: HighlightChartDay[]): number | null {
  const marks = days.map(({ isMarked }) => isMarked);
  const first = marks.indexOf(true);
  const last = marks.lastIndexOf(true);
  if (first === -1) {
    return null;
  }
  const center = last === days.length - 1 ? first : (first + last) / 2;
  return (center + 0.5) / days.length;
}

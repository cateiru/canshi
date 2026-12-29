import type { CSSProperties } from "react";
import { AxisLabels } from "./AxisLabels";
import styles from "./DayChart.module.css";
import type { ChartOf } from "./types";

/**
 * 日ごとの帯。印のある日の文字は、両端の文字と重なるときに優先する。
 * 両端の文字は期間の目盛りで、期間はカードの文で読めるため、読み上げの対象から外す
 */
export function DayChart({
  days,
  startLabel,
  endLabel,
  markedLabel,
}: ChartOf<"Day">) {
  const position = markedLabel ? markedPosition(days) : null;
  return (
    <div className={styles.chart}>
      <div
        className={styles.days}
        style={{ "--day-count": days.length } as CSSProperties}
        aria-hidden="true"
      >
        {days.map(({ date, isMarked }) => (
          <span key={date} className={styles.day} data-marked={isMarked} />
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

/**
 * 印のある日の文字を置く位置。印が続くときは真ん中に置く。最後の日まで続いているときは、
 * 「12月10日から」のように始まりを表すため、始まった日に置く
 */
function markedPosition(days: ChartOf<"Day">["days"]): number | null {
  const first = days.findIndex(({ isMarked }) => isMarked);
  const last = days.findLastIndex(({ isMarked }) => isMarked);
  if (first === -1) {
    return null;
  }
  const center = last === days.length - 1 ? first : (first + last) / 2;
  return (center + 0.5) / days.length;
}

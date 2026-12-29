import { TbCheck, TbX } from "react-icons/tb";
import type { ChartOf } from "./types";
import styles from "./WeekdayChart.module.css";

const WEEKDAY_LABELS = ["日", "月", "火", "水", "木", "金", "土"];

const MARK_ICONS = { FILL: null, CHECK: TbCheck, CROSS: TbX };

/** 曜日の丸。何日あったかはカードの文で読めるため、すべて読み上げの対象から外す */
export function WeekdayChart({ days, mark }: ChartOf<"Weekday">) {
  const MarkIcon = MARK_ICONS[mark];
  return (
    <div className={styles.days} aria-hidden="true">
      {days.map(({ date, isMarked }) => (
        <div key={date} className={styles.day}>
          <span className={styles.circle} data-marked={isMarked}>
            {isMarked && MarkIcon ? (
              <MarkIcon size={14} strokeWidth={3.5} />
            ) : null}
          </span>
          {WEEKDAY_LABELS[new Date(date).getUTCDay()]}
        </div>
      ))}
    </div>
  );
}

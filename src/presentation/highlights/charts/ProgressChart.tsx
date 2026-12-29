import { AxisLabels } from "./AxisLabels";
import styles from "./ProgressChart.module.css";
import type { ChartOf } from "./types";

/** 進み具合の線。今の位置の文字は、両端の文字と重なるときは出さない（カードの文で読めるため） */
export function ProgressChart({
  startLabel,
  currentLabel,
  endLabel,
  progress,
}: ChartOf<"Progress">) {
  const position = Math.min(Math.max(progress, 0), 1);
  const percent = `${position * 100}%`;
  return (
    <div>
      <div className={styles.track} aria-hidden="true">
        <span className={styles.fill} style={{ width: percent }} />
        <span className={styles.current} style={{ left: percent }} />
      </div>
      <AxisLabels
        start={startLabel}
        end={endLabel}
        middle={{ text: currentLabel, position }}
        priority="ends"
      />
    </div>
  );
}

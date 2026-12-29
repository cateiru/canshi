import { AxisLabels } from "./AxisLabels";
import styles from "./ProgressChart.module.css";

export type ProgressChartProps = {
  startLabel: string;
  /** 今の位置に添える文字 */
  currentLabel: string;
  endLabel: string;
  /** 始まりが 0、終わりが 1 */
  progress: number;
};

/** 進み具合の線。今の位置の文字は、両端の文字と重なるときは出さない（カードの文で読めるため） */
export function ProgressChart({
  startLabel,
  currentLabel,
  endLabel,
  progress,
}: ProgressChartProps) {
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

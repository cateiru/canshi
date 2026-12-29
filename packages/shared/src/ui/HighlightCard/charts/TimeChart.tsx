import { AnchoredText } from "./AnchoredText";
import anchoredStyles from "./AnchoredText.module.css";
import styles from "./TimeChart.module.css";

const HOURS_PER_DAY = 24;
const TICK_HOURS = [0, 6, 12, 18, 24];

export type TimeChartProps = {
  /** HH:MM */
  times: string[];
};

/** 時刻の線。何時ごろかはカードの文で読めるため、点も目盛りも読み上げの対象から外す */
export function TimeChart({ times }: TimeChartProps) {
  return (
    <div aria-hidden="true">
      <div className={styles.line}>
        {[...new Set(times)].map((time) => (
          <span
            key={time}
            className={styles.time}
            style={{ left: `${toDayRatio(time) * 100}%` }}
          />
        ))}
      </div>
      <div className={`${anchoredStyles.line} ${styles.ticks}`}>
        {TICK_HOURS.map((hour) => (
          <AnchoredText key={hour} position={hour / HOURS_PER_DAY}>
            {hour}時
          </AnchoredText>
        ))}
      </div>
    </div>
  );
}

/** HH:MM が、1 日のどこにあたるか。0 時が 0、24 時が 1 */
function toDayRatio(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours + minutes / 60) / HOURS_PER_DAY;
}

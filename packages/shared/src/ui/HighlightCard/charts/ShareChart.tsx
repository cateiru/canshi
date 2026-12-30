import chartStyles from "./chart.module.css";
import styles from "./ShareChart.module.css";
import type { HighlightChartValue } from "./types";

export type ShareChartProps = {
  segments: HighlightChartValue[];
};

/** 割合の帯。1 本を分け、下に同じ順で内訳を並べる */
export function ShareChart({ segments }: ShareChartProps) {
  return (
    <div className={styles.chart}>
      <div className={styles.band} aria-hidden="true">
        {segments
          .filter(({ value }) => value > 0)
          .map(({ label, value, isEmphasized }) => (
            <span
              key={label}
              className={styles.segment}
              data-emphasized={isEmphasized}
              style={{ flexGrow: value }}
            />
          ))}
      </div>
      <ul className={styles.breakdown}>
        {segments.map(({ label, valueText, isEmphasized }) => (
          <li
            key={label}
            className={isEmphasized ? chartStyles.value : chartStyles.label}
          >
            {label} <span className={styles.valueText}>{valueText}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

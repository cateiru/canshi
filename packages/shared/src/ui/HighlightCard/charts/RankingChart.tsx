import chartStyles from "./chart.module.css";
import styles from "./RankingChart.module.css";
import { toPercent } from "./scale";
import type { HighlightChartValue } from "./types";

export type RankingChartProps = {
  /** 多い順に並べて渡す */
  items: HighlightChartValue[];
};

/** 順位の横棒。名前が長いため、棒は名前と値の下に置く */
export function RankingChart({ items }: RankingChartProps) {
  const max = Math.max(...items.map(({ value }) => value));
  return (
    <ol className={styles.items}>
      {items.map(({ label, value, valueText, isEmphasized }) => (
        <li key={label}>
          <div className={styles.header} data-emphasized={isEmphasized}>
            <span className={`${chartStyles.label} ${chartStyles.name}`}>
              {label}
            </span>
            <span className={chartStyles.value}>{valueText}</span>
          </div>
          <span
            className={`${chartStyles.bar} ${styles.bar}`}
            data-emphasized={isEmphasized}
            style={{ width: toPercent(value, max) }}
            aria-hidden="true"
          />
        </li>
      ))}
    </ol>
  );
}

import chartStyles from "./chart.module.css";
import styles from "./ListChart.module.css";
import type { HighlightChartValue } from "./types";

export type ListChartProps = {
  items: Omit<HighlightChartValue, "value">[];
};

/** 項目の一覧。印・名前・値を 1 行に並べる */
export function ListChart({ items }: ListChartProps) {
  return (
    <dl className={styles.items}>
      {items.map(({ label, valueText, isEmphasized }) => (
        <div key={label} className={styles.item} data-emphasized={isEmphasized}>
          <dt className={styles.label}>
            <span className={styles.marker} aria-hidden="true" />
            <span className={chartStyles.name}>{label}</span>
          </dt>
          <dd className={styles.value}>{valueText}</dd>
        </div>
      ))}
    </dl>
  );
}

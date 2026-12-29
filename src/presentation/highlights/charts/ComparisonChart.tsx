import styles from "./ComparisonChart.module.css";
import chartStyles from "./chart.module.css";
import { toPercent } from "./scale";
import type { ChartOf } from "./types";

/** 比較の横棒。長さは組ごとに、いちばん大きい値に合わせる（組が違うと単位も違うため） */
export function ComparisonChart({ groups, note }: ChartOf<"Comparison">) {
  return (
    <div>
      <div className={styles.groups}>
        {groups.map(({ title, bars }) => {
          const max = Math.max(...bars.map(({ value }) => value));
          return (
            <div key={title}>
              {title ? <p className={styles.title}>{title}</p> : null}
              <dl className={styles.bars}>
                {bars.map(({ label, value, valueText, isEmphasized }) => (
                  <div key={label} className={styles.row}>
                    <dt className={`${chartStyles.label} ${styles.label}`}>
                      {label}
                    </dt>
                    <dd className={styles.content}>
                      <span
                        className={`${chartStyles.bar} ${styles.bar}`}
                        data-emphasized={isEmphasized}
                        style={{ width: toPercent(value, max) }}
                        aria-hidden="true"
                      />
                      <span className={`${chartStyles.value} ${styles.value}`}>
                        {valueText}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          );
        })}
      </div>
      {note ? <p className={chartStyles.note}>{note}</p> : null}
    </div>
  );
}

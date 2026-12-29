import styles from "./ComparisonChart.module.css";
import chartStyles from "./chart.module.css";
import { toPercent } from "./scale";
import type { HighlightChartValue } from "./types";

export type ComparisonChartProps = {
  /** 「カロリー」「食べた量」のように、2 組を並べることもある */
  groups: {
    /** 組の名前。1 組だけのときは null */
    title: string | null;
    bars: HighlightChartValue[];
  }[];
  /** 下に添える補足 */
  note: string | null;
};

/** 比較の横棒。長さは組ごとに、いちばん大きい値に合わせる（組が違うと単位も違うため） */
export function ComparisonChart({ groups, note }: ComparisonChartProps) {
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

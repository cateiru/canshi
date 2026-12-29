import { Fragment } from "react";
import { AnchoredText } from "./AnchoredText";
import anchoredStyles from "./AnchoredText.module.css";
import styles from "./ColumnChart.module.css";
import chartStyles from "./chart.module.css";
import { toPercent } from "./scale";

type Column = ColumnChartProps["columns"][number];

export type ColumnChartProps = {
  /** 記録のない `null` は、0 と見分けられるよう何も描かない */
  columns: {
    label: string;
    value: number | null;
    valueText: string | null;
    isEmphasized: boolean;
  }[];
  /** 点線で重ねる平均 */
  average: number | null;
  /** 下に添える補足 */
  note: string | null;
};

/** 縦棒。値は強調した棒にだけ付け、ほかの棒のラベルは値のない目盛りとして、読み上げの対象から外す */
export function ColumnChart({ columns, average, note }: ColumnChartProps) {
  const max = Math.max(...columns.map(({ value }) => value ?? 0), average ?? 0);
  const isLabelShown = labelFilter(columns);
  return (
    <div>
      <div
        className={styles.chart}
        style={{
          gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
        }}
      >
        {average === null ? null : (
          <div className={styles.layer} aria-hidden="true">
            <span
              className={styles.average}
              style={{ bottom: toPercent(average, max) }}
            />
          </div>
        )}
        {columns
          .map((column, index) => ({ ...column, index }))
          .map(({ index, label, value, valueText, isEmphasized }) => (
            <Fragment key={index}>
              {/* null は、0 と見分けられるよう何も描かない */}
              {value === null ? null : (
                <span
                  className={styles.column}
                  data-emphasized={isEmphasized}
                  style={{
                    gridColumn: index + 1,
                    height: toPercent(value, max),
                  }}
                  aria-hidden="true"
                />
              )}
              {isLabelShown(index) ? (
                <span
                  className={styles.label}
                  style={{ gridColumn: index + 1 }}
                  aria-hidden={!isEmphasized}
                >
                  {label}
                </span>
              ) : null}
              {isEmphasized && value !== null ? (
                <div className={styles.layer}>
                  <div
                    className={`${anchoredStyles.line} ${styles.value}`}
                    style={{ bottom: toPercent(value, max) }}
                  >
                    <AnchoredText
                      position={(index + 0.5) / columns.length}
                      className={`${chartStyles.value} ${styles.valueText}`}
                    >
                      {valueText}
                    </AnchoredText>
                  </div>
                </div>
              ) : null}
            </Fragment>
          ))}
      </div>
      {average === null ? null : (
        <p
          className={`${chartStyles.note} ${styles.legend}`}
          aria-hidden="true"
        >
          <span className={styles.legendLine} />
          点線は平均
        </p>
      )}
      {note ? <p className={chartStyles.note}>{note}</p> : null}
    </div>
  );
}

/** すべてのラベルを出す棒の数の上限（1 週間） */
const MAX_LABELED_COLUMNS = 7;
/** それより多いときに、間引いて出すラベルのおおよその数。1 年なら 3 か月おきになる */
const THINNED_LABEL_COUNT = 4;

/** ラベルを出す棒を選ぶ。間引くときも、強調した棒には必ず出し、近くて重なるものを代わりに省く */
function labelFilter(columns: Column[]): (index: number) => boolean {
  if (columns.length <= MAX_LABELED_COLUMNS) {
    return () => true;
  }
  const step = Math.ceil(columns.length / THINNED_LABEL_COUNT);
  const emphasized = columns.flatMap(({ isEmphasized }, index) =>
    isEmphasized ? [index] : [],
  );
  return (index) =>
    emphasized.includes(index) ||
    (index % step === 0 &&
      emphasized.every((other) => Math.abs(other - index) > step / 2));
}

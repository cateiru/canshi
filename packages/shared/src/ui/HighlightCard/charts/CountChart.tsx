import styles from "./CountChart.module.css";
import chartStyles from "./chart.module.css";

export type CountChartProps = {
  filledCount: number;
  outlinedCount: number;
  /** 塗りと枠の意味 */
  note: string | null;
};

/** 回数の四角。塗りの後に枠を並べる */
export function CountChart({
  filledCount,
  outlinedCount,
  note,
}: CountChartProps) {
  const squares = Array.from(
    { length: filledCount + outlinedCount },
    (_, index) => ({ position: index + 1, isFilled: index < filledCount }),
  );
  return (
    <div>
      <div className={styles.squares} aria-hidden="true">
        {squares.map(({ position, isFilled }) => (
          <span
            key={position}
            className={styles.square}
            data-filled={isFilled}
          />
        ))}
      </div>
      {note ? <p className={chartStyles.note}>{note}</p> : null}
    </div>
  );
}

import styles from "./BcsChart.module.css";
import chartStyles from "./chart.module.css";

const SCORES = [1, 2, 3, 4, 5];

export type BcsChartProps = {
  /** 今回の段階（1〜5） */
  score: number;
  previousScore: number | null;
  /** 塗りと点線の意味 */
  note: string | null;
};

/** BCS の段階。今回を塗り、前回を点線の枠にする。どの段階かは、カードの文と補足で読める */
export function BcsChart({ score, previousScore, note }: BcsChartProps) {
  return (
    <div>
      <div className={styles.scores} aria-hidden="true">
        {SCORES.map((step) => (
          <span
            key={step}
            className={styles.score}
            data-current={step === score}
            data-previous={step === previousScore}
          >
            {step}
          </span>
        ))}
      </div>
      {note ? <p className={chartStyles.note}>{note}</p> : null}
    </div>
  );
}

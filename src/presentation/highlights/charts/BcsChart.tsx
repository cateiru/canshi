import styles from "./BcsChart.module.css";
import chartStyles from "./chart.module.css";
import type { ChartOf } from "./types";

const SCORES = [1, 2, 3, 4, 5];

/** BCS の段階。今回を塗り、前回を点線の枠にする。どの段階かは、カードの文と補足で読める */
export function BcsChart({ score, previousScore, note }: ChartOf<"Bcs">) {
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

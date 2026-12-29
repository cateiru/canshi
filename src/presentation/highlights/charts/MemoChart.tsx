import chartStyles from "./chart.module.css";
import styles from "./MemoChart.module.css";
import type { ChartOf } from "./types";

/** メモの引用。本文は長いことがあるため、はじめの 3 行だけを出す */
export function MemoChart({ body, caption }: ChartOf<"Memo">) {
  return (
    <figure className={styles.memo}>
      <blockquote className={styles.body}>{body}</blockquote>
      <figcaption className={chartStyles.label}>{caption}</figcaption>
    </figure>
  );
}

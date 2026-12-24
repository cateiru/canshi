import { Alert, Button } from "@/components/ui";
import styles from "./GraphqlQueryFallback.module.css";
import type { GraphqlQueryResult } from "./useGraphqlQuery";

const PLACEHOLDER_COUNT = 3;

type GraphqlQueryFallbackProps = {
  query: Exclude<GraphqlQueryResult<unknown>, { status: "success" }>;
};

/** `useGraphqlQuery` で画面のデータを読んでいるあいだと、読めなかったときの表示 */
export function GraphqlQueryFallback({ query }: GraphqlQueryFallbackProps) {
  if (query.status === "error") {
    return (
      <div className={styles.error}>
        <Alert color="error">{query.message}</Alert>
        <Button variant="secondary" onPress={query.retry}>
          もう一度読み込む
        </Button>
      </div>
    );
  }
  return (
    <div className={styles.skeleton} role="status" aria-busy="true">
      <span className={styles.srOnly}>読み込んでいます</span>
      <span className={`${styles.bone} ${styles.breadcrumb}`} />
      <span className={`${styles.bone} ${styles.heading}`} />
      {Array.from({ length: PLACEHOLDER_COUNT }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 値を持たない枠で、順序も変わらない
        <div key={index} className={styles.card}>
          <span className={`${styles.bone} ${styles.lineShort}`} />
          <span className={`${styles.bone} ${styles.line}`} />
          <span className={`${styles.bone} ${styles.lineShort}`} />
        </div>
      ))}
    </div>
  );
}

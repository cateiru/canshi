import { Alert, Button } from "@/components/ui";
import styles from "./GraphqlQueryFallback.module.css";
import type { GraphqlQueryResult } from "./useGraphqlQuery";

type GraphqlQueryFallbackProps = {
  query: Exclude<GraphqlQueryResult<unknown>, { status: "success" }>;
};

/**
 * `useGraphqlQuery` で画面のデータを読んでいるあいだと、読めなかったときの表示。
 * 読み込みはすぐ終わることが多く、枠だけの表示（スケルトン）がちらつくと煩わしいため、読み上げにだけ伝える
 */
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
    <p className={styles.srOnly} role="status" aria-busy="true">
      読み込んでいます
    </p>
  );
}

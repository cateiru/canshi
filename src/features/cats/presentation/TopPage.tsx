"use client";

import { useEffect } from "react";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { useRouter } from "@/features/navigation/router";
import styles from "./CatsPage.module.css";
import { CatsPageDocument } from "./cats.generated";

/**
 * トップはねこ一覧。ねこが 1 匹だけなら、一覧を経由せずにそのねこの詳細を開く。
 * 移った先の画面がすぐに出るよう、匹数を数えるだけでなく、一覧と同じものを読む
 */
export function TopPage() {
  const router = useRouter();
  const query = useGraphqlQuery(CatsPageDocument, {});
  const households = query.status === "success" ? query.data.households : null;

  useEffect(() => {
    if (!households) {
      return;
    }
    const cats = households.flatMap((household) => household.cats);
    router.replace(cats.length === 1 ? `/cats/${cats[0].id}` : "/cats", {
      isAnimated: false,
    });
  }, [router, households]);

  return (
    <main className={styles.main}>
      <GraphqlQueryFallback
        // 読み終わってから移るまでのあいだも、読み込み中のままにする
        query={
          query.status === "success"
            ? { status: "loading", reload: query.reload }
            : query
        }
      />
    </main>
  );
}

"use client";

import { useEffect } from "react";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { resolveHouseholdFeedingRecordPath } from "@/features/feeding-schedules/domain/feedingRecordPath";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { useRouter } from "@/features/navigation/router";
import styles from "./FeedingRecordsPage.module.css";
import { HouseholdFeedingRecordPageDocument } from "./feedingRecords.generated";

/**
 * 家についてのごはんの通知から開く画面。家の今の猫（メモリーへ移した猫を除く）が 1 匹ならその猫のごはん記録の追加画面へ、
 * それ以外（複数いる・いない・家のメンバーでない）なら猫一覧へ移る
 */
export function HouseholdFeedingRecordPage({
  householdId,
}: {
  householdId: string;
}) {
  const router = useRouter();
  const query = useGraphqlQuery(HouseholdFeedingRecordPageDocument, {});
  const cats = query.status === "success" ? query.data.cats : null;

  useEffect(() => {
    if (!cats) {
      return;
    }
    // メモリーへ移した猫には記録できないため、記録できる猫だけで数える
    const catIds = cats
      .filter((cat) => cat.household.id === householdId && !isMemorialCat(cat))
      .map((cat) => cat.id);
    router.replace(resolveHouseholdFeedingRecordPath(catIds), {
      isAnimated: false,
    });
  }, [router, cats, householdId]);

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

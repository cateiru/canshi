"use client";

import { useMemo, useState } from "react";
import { useGraphqlQueryOnOpen } from "@/features/graphql/presentation/client/useGraphqlQueryOnOpen";
import { getNaiveUtcNow } from "@/features/shared/datetime";
import { FeedingChart } from "./FeedingChart";
import { FeedingChartDocument } from "./feedingRecords.generated";

/** 猫のごはんの推移のグラフ。開いたときに、すべての期間の日ごとの合計を読む */
export function CatFeedingChart({ catId }: { catId: string }) {
  const [now] = useState(getNaiveUtcNow);
  const { data, onOpen, fallback } = useGraphqlQueryOnOpen(
    FeedingChartDocument,
    { catId },
  );
  const points = useMemo(
    () =>
      (data?.cat?.feedingChart ?? []).map(({ date, totals }) => ({
        occurredAtIso: `${date}T00:00:00.000Z`,
        totalIntakeG: totals.intakeG,
        totalIntakeMl: totals.intakeMl,
        totalKcal: totals.kcal,
      })),
    [data],
  );

  return (
    <FeedingChart
      points={points}
      now={now.toISOString()}
      onOpen={onOpen}
      fallback={fallback}
    />
  );
}

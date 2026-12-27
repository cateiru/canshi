"use client";

import { useMemo, useState } from "react";
import { useGraphqlQueryOnOpen } from "@/features/graphql/presentation/client/useGraphqlQueryOnOpen";
import { combineDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import { toWeightChartPoints } from "./chart";
import { WeightChart } from "./WeightChart";
import { WeightChartDocument } from "./weightRecords.generated";

/** 猫の体重の推移のグラフ。開いたときに、すべての期間の記録を読む */
export function CatWeightChart({ catId }: { catId: string }) {
  const [now] = useState(getNaiveUtcNow);
  const { data, onOpen, fallback } = useGraphqlQueryOnOpen(
    WeightChartDocument,
    { catId },
  );
  const points = useMemo(
    () =>
      toWeightChartPoints(
        (data?.cat?.weightChart ?? []).map(
          ({ recordId, date, time, catWeightKg }) => ({
            id: recordId,
            occurredAt: combineDateTimeUtc(date, time),
            catWeightKg,
          }),
        ),
      ),
    [data],
  );

  return (
    <WeightChart
      points={points}
      now={now.toISOString()}
      onOpen={onOpen}
      fallback={fallback}
    />
  );
}

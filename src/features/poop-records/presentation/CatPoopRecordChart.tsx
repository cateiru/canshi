"use client";

import { useMemo, useState } from "react";
import { useGraphqlQueryOnOpen } from "@/features/graphql/presentation/client/useGraphqlQueryOnOpen";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { combineDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import { firstPoopChartDate, toPoopChartPoints } from "./chart";
import { PoopRecordChart } from "./PoopRecordChart";
import { PoopRecordChartDocument } from "./poopRecords.generated";

/** 猫のうんちの時間帯のグラフ。開いたときに、グラフに出せる期間の記録を読む */
export function CatPoopRecordChart({ catId }: { catId: string }) {
  const [now] = useState(getNaiveUtcNow);
  const { data, onOpen, fallback } = useGraphqlQueryOnOpen(
    PoopRecordChartDocument,
    { catId, from: firstPoopChartDate(now) },
  );
  const points = useMemo(
    () =>
      toPoopChartPoints(
        (data?.cat?.poopChart ?? []).map(
          ({ recordId, date, time, consistency }) => ({
            id: recordId,
            occurredAt: combineDateTimeUtc(date, time),
            consistency: fromGraphqlEnum(consistency),
          }),
        ),
      ),
    [data],
  );

  return (
    <PoopRecordChart
      points={points}
      now={now.toISOString()}
      onOpen={onOpen}
      fallback={fallback}
    />
  );
}

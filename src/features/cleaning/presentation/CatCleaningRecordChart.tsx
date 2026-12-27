"use client";

import { useMemo, useState } from "react";
import { useGraphqlQueryOnOpen } from "@/features/graphql/presentation/client/useGraphqlQueryOnOpen";
import { getNaiveUtcNow } from "@/features/shared/datetime";
import { CleaningRecordChart } from "./CleaningRecordChart";
import { CleaningRecordChartDocument } from "./cleaningRecords.generated";
import { getLastYearRange } from "./recordChart";

/** 掃除対象の実施日カレンダー。開いたときに、直近 1 年分の記録を読む */
export function CatCleaningRecordChart({
  catId,
  targetId,
}: {
  catId: string;
  targetId: string;
}) {
  const [range] = useState(() => getLastYearRange(getNaiveUtcNow()));
  const { data, onOpen, fallback } = useGraphqlQueryOnOpen(
    CleaningRecordChartDocument,
    { catId, targetId, ...range },
  );
  const days = useMemo(
    () =>
      (data?.cleaningTarget?.calendar ?? []).map(({ date, count }) => ({
        day: date,
        value: count,
      })),
    [data],
  );

  return (
    <CleaningRecordChart
      data={days}
      range={range}
      onOpen={onOpen}
      fallback={fallback}
    />
  );
}

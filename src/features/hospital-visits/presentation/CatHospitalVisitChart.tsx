"use client";

import { useMemo, useState } from "react";
import { useGraphqlQueryOnOpen } from "@/features/graphql/presentation/client/useGraphqlQueryOnOpen";
import { getNaiveUtcNow } from "@/features/shared/datetime";
import { getLastYearRange } from "./chart";
import { HospitalVisitChart } from "./HospitalVisitChart";
import { HospitalVisitCalendarDocument } from "./hospitalVisits.generated";

/** 猫の通院日カレンダー。開いたときに、直近 1 年の通院した日を読む */
export function CatHospitalVisitChart({ catId }: { catId: string }) {
  const [range] = useState(() => getLastYearRange(getNaiveUtcNow()));
  const { data, onOpen, fallback } = useGraphqlQueryOnOpen(
    HospitalVisitCalendarDocument,
    { catId, ...range },
  );
  const days = useMemo(
    () =>
      (data?.cat?.hospitalVisitCalendar ?? []).map(({ date, count }) => ({
        day: date,
        value: count,
      })),
    [data],
  );

  return (
    <HospitalVisitChart
      data={days}
      range={range}
      onOpen={onOpen}
      fallback={fallback}
    />
  );
}

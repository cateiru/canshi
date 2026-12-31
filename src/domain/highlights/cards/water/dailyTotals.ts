import {
  getNaiveLocalDateParts,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { latestOf } from "../../calculations";
import type { HighlightWaterRecord } from "../../sources";
import type { DailyAmounts } from "../../weeklyAmounts";

/** 1 日に飲んだ量 */
export type WaterDay = {
  intakeMl: number;
  /** こぼれた記録があり、飲んだ量が多めに出ているか */
  hasSpill: boolean;
  /** もとになった記録のうち、いちばん新しいものの日時 */
  latestAt: Date;
};

/** 日ごとの飲んだ量。残量のない記録だけを除くと 1 日の合計が小さく見えるため、その日ごと除く */
export function toDailyTotals(
  records: readonly HighlightWaterRecord[],
): DailyAmounts<WaterDay> {
  const recordsByDay = Map.groupBy(records, ({ occurredAt }) =>
    localDateKey(getNaiveLocalDateParts(occurredAt)),
  );
  return new Map(
    [...recordsByDay].flatMap(([day, ofDay]) => {
      const intakes = ofDay.flatMap(
        ({ estimatedIntakeMl }) => estimatedIntakeMl ?? [],
      );
      if (intakes.length < ofDay.length) {
        return [];
      }
      return [
        [
          day,
          {
            intakeMl: intakes.reduce((sum, intake) => sum + intake, 0),
            hasSpill: ofDay.some(({ hasSpill }) => hasSpill),
            latestAt: latestOf(ofDay.map(({ occurredAt }) => occurredAt)),
          },
        ],
      ];
    }),
  );
}

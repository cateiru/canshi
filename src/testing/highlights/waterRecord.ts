import type { HighlightWaterRecord } from "@/domain/highlights/sources";
import {
  addDays,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { combineDateTimeUtc } from "@/shared/datetime";

/** テスト用の、`today` の `daysAgo` 日前の 19 時の水の記録。残量のないものを、`values` で変える */
export const waterRecord = (
  today: string,
  daysAgo: number,
  values: Partial<HighlightWaterRecord> = {},
): HighlightWaterRecord => ({
  occurredAt: combineDateTimeUtc(
    localDateKey(addDays(parseDateOnly(today), -daysAgo)),
    "19:00",
  ),
  estimatedIntakeMl: null,
  hasSpill: false,
  wasWaterChanged: false,
  subjectiveAmount: null,
  ...values,
});

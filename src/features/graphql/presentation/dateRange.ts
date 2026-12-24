import { z } from "zod";
import type { DateRange } from "@/db/dateRange";
import { combineDateTimeUtc } from "@/features/shared/datetime";
import type { GraphqlBuilder } from "./builder";
import { type GraphqlFieldErrors, invalidInputError } from "./errors";

/*
 * グラフ・集計の項目の期間。一覧（`pagination.ts`）と違い、期間に入るものをすべて返す
 */

type DateRangeArgs = { from?: string | null; to?: string | null };

/** 期間を日付で絞る引数。`toDateRange` で確かめてから使う */
export function dateRangeArgs(builder: GraphqlBuilder) {
  return builder.args((t) => ({
    from: t.field({
      type: "LocalDate",
      description: "この日から（この日を含む）。省略すると、始まりを絞らない",
    }),
    to: t.field({
      type: "LocalDate",
      description: "この日まで（この日を含む）。省略すると、終わりを絞らない",
    }),
  }));
}

/** グラフの点の数の目安（クエリの上限を数えるのに使う）。どの画面でも最初に表示する 3 ヶ月分 */
export const TYPICAL_CHART_POINTS = 90;

const dateSchema = z.string().date();

const INVALID_DATE_ERROR = "日付の形式が正しくありません";

/** 引数 `name` の日付が、暦にある日付かを確かめる */
export function parseDateArg(name: string, date: string): string {
  if (!dateSchema.safeParse(date).success) {
    throw invalidInputError({ [name]: [INVALID_DATE_ERROR] });
  }
  return date;
}

/** 期間の引数を確かめ、読む範囲にする */
export function toDateRange({ from, to }: DateRangeArgs): DateRange {
  const fieldErrors: GraphqlFieldErrors = {};
  for (const [name, date] of Object.entries({ from, to })) {
    if (date != null && !dateSchema.safeParse(date).success) {
      fieldErrors[name] = [INVALID_DATE_ERROR];
    }
  }
  if (from != null && to != null && to < from) {
    fieldErrors.to ??= ["from 以降の日付を指定してください"];
  }
  if (Object.keys(fieldErrors).length > 0) {
    throw invalidInputError(fieldErrors);
  }
  return {
    from: from == null ? null : startOf(from),
    until: to == null ? null : new Date(startOf(to).getTime() + DAY_MS),
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** 記録の日時は、時計の数字をそのまま UTC として保存しているため、日付の始まりも UTC で求める */
function startOf(date: string): Date {
  return combineDateTimeUtc(date, "00:00");
}

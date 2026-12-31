import type { BatchItem } from "drizzle-orm/batch";
import { getDb } from "@/db/client";
import type { HighlightSources } from "@/domain/highlights/sources";
import type { HighlightSource, HighlightSourceContext } from "./source";
import {
  familyRecords,
  recordCounts,
  recordedDates,
} from "./sources/allRecords";
import { brushingRecords } from "./sources/brushing";
import { cleaningTargets } from "./sources/cleaning";
import { expenses } from "./sources/expense";
import {
  earlierCalorieDays,
  feedingMonths,
  feedingRecords,
  feedingSchedules,
  newFoodProducts,
} from "./sources/feeding";
import { hospitalVisits } from "./sources/hospitalVisit";
import {
  endedMedicationDays,
  medicationDoses,
  medications,
} from "./sources/medication";
import { memoLabels, memos } from "./sources/memo";
import { notificationSettings } from "./sources/notificationSettings";
import { poopRecords } from "./sources/poop";
import { shampooPerformedAts } from "./sources/shampoo";
import { symptomStatusChanges, symptoms } from "./sources/symptom";
import { vomitRecords } from "./sources/vomit";
import { waterMonths, waterRecords } from "./sources/water";
import { weightRecords } from "./sources/weight";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** ハイライトに使うすべての読み取り。`HighlightSources` に足すと、ここに足すまで型のエラーになる */
const SOURCES: {
  [Name in keyof HighlightSources]: (
    context: HighlightSourceContext,
  ) => HighlightSource<HighlightSources[Name]>;
} = {
  notificationSettings,
  feedingRecords,
  earlierCalorieDays,
  feedingMonths,
  feedingSchedules,
  newFoodProducts,
  poopRecords,
  waterRecords,
  waterMonths,
  weightRecords,
  vomitRecords,
  symptoms,
  symptomStatusChanges,
  medications,
  medicationDoses,
  endedMedicationDays,
  hospitalVisits,
  expenses,
  brushingRecords,
  shampooPerformedAts,
  cleaningTargets,
  memos,
  memoLabels,
  recordedDates,
  recordCounts,
  familyRecords,
};

/**
 * 猫の ID → ハイライトを決めるのに使う記録と設定。指定した猫はすべて Map に入れて返す
 * （猫を参照できるかは呼び出し元で確かめる）。`now` は naive UTC（`getNaiveUtcNow`）で渡す。
 *
 * カードが何種類になっても D1 への往復が増えないよう、すべての文を 1 回の `db.batch` で読む
 */
export async function listHighlightSources(
  catIds: readonly string[],
  now: Date,
  d1: D1Database,
): Promise<Map<string, HighlightSources>> {
  const db = getDb(d1);
  const until = new Date(
    (Math.floor(now.getTime() / MS_PER_DAY) + 1) * MS_PER_DAY,
  );
  const sources = Object.entries(SOURCES).map(([name, prepare]) => {
    const source: HighlightSource<unknown> = prepare({
      db,
      catIds,
      now,
      until,
    });
    return { name, ...source };
  });
  const results = await db.batch(
    sources.map(({ statement }) => statement) as [
      BatchItem<"sqlite">,
      ...BatchItem<"sqlite">[],
    ],
  );
  const readers = sources.map(
    ({ name, valuesOf }, index) => [name, valuesOf(results[index])] as const,
  );
  return new Map(
    catIds.map((catId) => [
      catId,
      Object.fromEntries(
        readers.map(([name, read]) => [name, read(catId)]),
      ) as HighlightSources,
    ]),
  );
}

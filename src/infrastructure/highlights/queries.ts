import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { catIdsTable } from "@/db/recordPages";
import { type Cat, catRevisions, cats } from "@/db/schema";
import { endOfDay } from "@/domain/highlights/clock";
import type { HighlightSources } from "@/domain/highlights/sources";
import { currentRevision } from "./cache";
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

/** ハイライトを求めるのに使うもの */
export type HighlightMaterials = {
  cat: Cat;
  /** 読んだときの猫の番号（`cat_revisions`）。求めたものを、次に猫・記録が変わるまで使うために使う */
  revision: number;
  sources: HighlightSources;
};

/**
 * 猫の ID → ハイライトを決めるのに使う猫・記録・設定。削除された猫は含まない（猫を参照できるかは呼び出し元で
 * 確かめる）。`now` は naive UTC（`getNaiveUtcNow`）で渡す。
 *
 * カードが何種類になっても D1 への往復が増えないよう、すべての文を 1 回の `db.batch` で読む。猫と番号も同じ batch で
 * 読むのは、別に読むと、あいだに編集された猫のハイライトを、編集前の中身のまま新しい番号で残してしまうため
 */
export async function listHighlightSources(
  catIds: readonly string[],
  now: Date,
  d1: D1Database,
): Promise<Map<string, HighlightMaterials>> {
  const db = getDb(d1);
  const until = endOfDay(now);
  const catRows = db
    .select({ cat: cats, revision: currentRevision.as("current_revision") })
    .from(catIdsTable(catIds))
    .innerJoin(cats, sql`${cats.id} = cat_ids.value`)
    .leftJoin(catRevisions, eq(catRevisions.catId, cats.id));
  const sources = Object.entries(SOURCES).map(([name, prepare]) => {
    const source: HighlightSource<unknown> = prepare({
      db,
      catIds,
      now,
      until,
    });
    return { name, ...source };
  });
  const [foundCats, ...results] = await db.batch([
    catRows,
    ...sources.map(({ statement }) => statement),
  ]);
  const readers = sources.map(
    ({ name, valuesOf }, index) => [name, valuesOf(results[index])] as const,
  );
  return new Map(
    foundCats.map(({ cat, revision }) => [
      cat.id,
      {
        cat,
        revision,
        sources: Object.fromEntries(
          readers.map(([name, read]) => [name, read(cat.id)]),
        ) as HighlightSources,
      },
    ]),
  );
}

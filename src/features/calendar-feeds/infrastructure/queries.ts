import { and, eq, inArray, isNotNull, isNull, max } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  calendarFeeds,
  cleaningRecords,
  cleaningTargets,
  hospitalVisits,
  medications,
} from "@/db/schema";
import type { CalendarFeedSources } from "@/domain/calendar-feeds/feedEvents";
import { isMemorialCat } from "@/domain/cats/memorial";
import {
  accessibleCatIdsQuery,
  listCatsForUser,
} from "@/features/households/infrastructure/queries";

/** ユーザーの購読 URL。発行していなければ null。トークンのハッシュは返さない */
export async function getCalendarFeedForUser(userId: string, d1: D1Database) {
  const [feed] = await getDb(d1)
    .select({
      id: calendarFeeds.id,
      lastAccessedAt: calendarFeeds.lastAccessedAt,
      createdAt: calendarFeeds.createdAt,
      updatedAt: calendarFeeds.updatedAt,
    })
    .from(calendarFeeds)
    .where(eq(calendarFeeds.userId, userId))
    .limit(1);
  return feed ?? null;
}

/** トークンのハッシュから購読 URL を探す。見つからなければ null */
export async function findCalendarFeedByTokenHash(
  tokenHash: string,
  d1: D1Database,
) {
  const [feed] = await getDb(d1)
    .select({ id: calendarFeeds.id, userId: calendarFeeds.userId })
    .from(calendarFeeds)
    .where(eq(calendarFeeds.tokenHash, tokenHash))
    .limit(1);
  return feed ?? null;
}

/**
 * フィードに載せる予定の元になるデータ。ユーザーが所属するすべての家のねこのうち、
 * メモリーへ移していないねこの分を読む。ねこの ID は D1 のバインドの上限を超えないよう、
 * 配列ではなくサブクエリで絞り込む
 */
export async function listCalendarFeedSources(
  userId: string,
  d1: D1Database,
): Promise<CalendarFeedSources> {
  const db = getDb(d1);
  const cats = (await listCatsForUser(userId, d1)).filter(
    (cat) => !isMemorialCat(cat),
  );
  if (cats.length === 0) {
    return {
      cats: [],
      cleaningTargets: [],
      hospitalVisits: [],
      medications: [],
    };
  }
  const catIds = accessibleCatIdsQuery(db, userId);

  const [targets, lastPerformed, visits, medicationRows] = await Promise.all([
    db
      .select({
        id: cleaningTargets.id,
        catId: cleaningTargets.catId,
        name: cleaningTargets.name,
        frequencyValue: cleaningTargets.frequencyValue,
        frequencyUnit: cleaningTargets.frequencyUnit,
      })
      .from(cleaningTargets)
      .where(
        and(
          inArray(cleaningTargets.catId, catIds),
          eq(cleaningTargets.isActive, true),
        ),
      ),
    db
      .select({
        cleaningTargetId: cleaningRecords.cleaningTargetId,
        lastPerformedAt: max(cleaningRecords.performedAt),
      })
      .from(cleaningRecords)
      .where(
        and(
          inArray(cleaningRecords.catId, catIds),
          isNull(cleaningRecords.deletedAt),
        ),
      )
      .groupBy(cleaningRecords.cleaningTargetId),
    db
      .select({
        catId: hospitalVisits.catId,
        nextVisitAt: hospitalVisits.nextVisitAt,
      })
      .from(hospitalVisits)
      .where(
        and(
          inArray(hospitalVisits.catId, catIds),
          isNull(hospitalVisits.deletedAt),
          isNotNull(hospitalVisits.nextVisitAt),
        ),
      ),
    db
      .select({
        id: medications.id,
        catId: medications.catId,
        name: medications.name,
        startDate: medications.startDate,
        endDate: medications.endDate,
        archivedAt: medications.archivedAt,
      })
      .from(medications)
      .where(
        and(inArray(medications.catId, catIds), isNull(medications.deletedAt)),
      ),
  ]);

  const lastPerformedByTarget = new Map(
    lastPerformed.map((row) => [row.cleaningTargetId, row.lastPerformedAt]),
  );
  return {
    cats: cats.map((cat) => ({
      id: cat.id,
      name: cat.name,
      birthDate: cat.birthDate,
      birthDatePrecision: cat.birthDatePrecision,
    })),
    cleaningTargets: targets.map((target) => ({
      ...target,
      lastPerformedAt: lastPerformedByTarget.get(target.id) ?? null,
    })),
    hospitalVisits: visits.flatMap(({ nextVisitAt, ...visit }) =>
      nextVisitAt ? [{ ...visit, nextVisitAt }] : [],
    ),
    medications: medicationRows,
  };
}

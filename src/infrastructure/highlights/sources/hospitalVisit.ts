import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { belongsTo, catIdsTable, groupByOwner } from "@/db/recordPages";
import {
  expenseRecordHospitalVisits,
  expenseRecords,
  hospitalVisits as hospitalVisitsTable,
  symptoms,
} from "@/db/schema";
import { type HighlightSourceContext, highlightSource } from "../source";

/** 通院の記録。古い順で、症状の名前と病院代を添える */
export function hospitalVisits({ db, catIds, until }: HighlightSourceContext) {
  const { id, visitedAt, reason, nextVisitAt, symptomId } = hospitalVisitsTable;
  return highlightSource(
    db
      .select({
        ownerId: sql<string>`cat_ids.value`,
        record: {
          visitedAt,
          reason,
          nextVisitAt,
          symptomType: symptoms.symptomType,
        },
        expense: { id: expenseRecords.id, amountYen: expenseRecords.amountYen },
      })
      .from(catIdsTable(catIds))
      .innerJoin(
        hospitalVisitsTable,
        belongsTo(
          hospitalVisitsTable,
          { owner: ({ catId }) => catId, at: ({ visitedAt }) => visitedAt },
          // 1 年以上前の通院や、そのときの予約も要る（ふつうは年に数回で、長く使っても多くない）
          { from: null, until },
        ),
      )
      .leftJoin(
        symptoms,
        and(eq(symptoms.id, symptomId), isNull(symptoms.deletedAt)),
      )
      .leftJoin(
        expenseRecordHospitalVisits,
        eq(expenseRecordHospitalVisits.hospitalVisitId, id),
      )
      .leftJoin(
        expenseRecords,
        and(
          eq(expenseRecords.id, expenseRecordHospitalVisits.expenseRecordId),
          isNull(expenseRecords.deletedAt),
        ),
      )
      .orderBy(asc(visitedAt), asc(id)),
    (rows) => {
      const visitsByCat = groupByOwner(
        rows.map(({ ownerId, record, expense }) => ({
          ownerId,
          record: { ...record, expense },
        })),
      );
      return (catId) => visitsByCat.get(catId) ?? [];
    },
  );
}

import { and, eq, inArray, type SQL, type SQLWrapper, sql } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import type { getDb } from "./client";
import { insertWhere } from "./conditionalInsert";
import {
  type RecordActor,
  type RecordChangeLogAction,
  type RecordChangeLogRecordType,
  recordChangeLogs,
} from "./schema/record-change-logs";
import { type SymptomStatus, symptoms } from "./schema/symptoms";

type Db = ReturnType<typeof getDb>;

/** 履歴に残す操作。症状では、変わった状態の渡し忘れに型で気づけるよう、`symptomStatus` を必須にする */
type RecordChange = {
  recordId: string;
  action: RecordChangeLogAction;
  actor: RecordActor;
} & (
  | { recordType: Exclude<RecordChangeLogRecordType, "symptom"> }
  | {
      recordType: "symptom";
      /** この保存で変わった後の状態。作成では作った状態、編集では `changedSymptomStatus`、変えない操作では null */
      symptomStatus: SymptomStatus | SQL | null;
    }
);

/**
 * 記録の作成・編集・削除の履歴を 1 行追加する文。記録を書き込む文と同じ batch に並べ、
 * 書き込みと履歴の片方だけが残らないようにする。
 *
 * `condition` には、記録を書き込む文と同じ条件を渡す。書き込みが条件で断られたときに、
 * 履歴だけが残らないようにするため。文を並べる順番は次のとおり。
 * - 追加：記録を挿入する文の後（挿入された行を条件で見る）
 * - 編集：記録を更新する文の後。更新で偽になる条件（「未解消なら」など）や、更新の前の値を見る式
 *   （`changedSymptomStatus`）を含むときは前
 * - 論理削除：記録を更新する文の前（更新の後は `deleted_at IS NULL` が偽になるため）
 */
export function insertRecordChangeLog(
  db: Db,
  change: RecordChange,
  condition?: SQLWrapper,
) {
  return insertWhere(
    db,
    recordChangeLogs,
    {
      recordType: change.recordType,
      recordId: change.recordId,
      action: change.action,
      userId: change.actor.userId,
      mcpClientId: change.actor.mcpClientId,
      apiTokenId: change.actor.apiTokenId,
      symptomStatus:
        change.recordType === "symptom" ? change.symptomStatus : null,
    },
    condition,
  );
}

/**
 * 症状を編集するときに履歴へ入れる状態。今の状態から変わるときだけ `status` になり、変わらなければ NULL になる。
 * 確認と書き込みの間に別の端末から変えられても正しく比べられるよう、先に読まずに文の中で比べる。
 * 今の状態を見るため、履歴の文は症状を更新する文の前に並べる
 */
export function changedSymptomStatus(id: string, status: SymptomStatus): SQL {
  return sql`CASE WHEN (
    SELECT ${symptoms.status} FROM ${symptoms} WHERE ${symptoms.id} = ${id}
  ) <> ${status} THEN ${status} END`;
}

/**
 * 物理削除する記録の履歴を消す文。記録を消す文より前に並べる。
 * `where` には、物理削除する記録を選ぶ条件を渡す
 */
export function deleteRecordChangeLogsOf(
  db: Db,
  recordType: RecordChangeLogRecordType,
  table: SQLiteTable & { id: SQLiteColumn },
  where: SQL | undefined,
) {
  return db
    .delete(recordChangeLogs)
    .where(
      and(
        eq(recordChangeLogs.recordType, recordType),
        inArray(
          recordChangeLogs.recordId,
          db.select({ id: table.id }).from(table).where(where),
        ),
      ),
    );
}

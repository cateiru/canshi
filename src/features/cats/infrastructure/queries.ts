import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { cats } from "@/db/schema";

/**
 * 家を問わずすべての猫を返す。ユーザーによる認可を伴わないため、通知の生成
 * （Workflow）のようにユーザーに表示しない処理だけで使う。ユーザーに見せる猫は
 * `listCatsForUser`・`getCatForUser`（`src/features/households/infrastructure/queries.ts`）で取得する
 */
export async function listAllCats(d1?: D1Database) {
  const db = getDb(d1);
  return db.select().from(cats).orderBy(desc(cats.createdAt));
}

import { isMemorialCat } from "@/features/cats/domain/memorial";
import { listCatsForUser } from "@/features/households/infrastructure/queries";
import type { ExpenseFormFieldErrors } from "../domain/schema";

/**
 * 関連する猫に、メモリーへ移した猫を新しく加えようとしていれば、入力のエラーを返す。すでに関連する猫に
 * 含まれている（`currentCatIds`）メモリーの猫は、そのまま残してよい
 */
export async function findMemorialCatErrors(
  userId: string,
  catIds: readonly string[],
  currentCatIds: readonly string[] = [],
  d1?: D1Database,
): Promise<ExpenseFormFieldErrors | null> {
  const cats = await listCatsForUser(userId, d1);
  const addsMemorialCat = cats.some(
    (cat) =>
      isMemorialCat(cat) &&
      catIds.includes(cat.id) &&
      !currentCatIds.includes(cat.id),
  );
  return addsMemorialCat
    ? {
        catIds: ["メモリーに移したねこは、関連するねこに新しく加えられません"],
      }
    : null;
}

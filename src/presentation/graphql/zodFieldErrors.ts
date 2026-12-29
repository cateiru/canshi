import type { z } from "zod";

/**
 * zod のエラーを項目ごとに分ける。明細のように、項目を持つものの一覧では、項目の名前を
 * 「一覧の名前.位置.項目の名前」（例：`items.0.givenAmountG`）にする。サーバーが返すエラーと、画面で先に
 * 確かめたエラーを同じ形にするため、両方で使う。どの項目のものでもないエラーは `formErrors` に入れる
 */
export function splitZodErrors(error: z.ZodError) {
  const fieldErrors: Record<string, string[]> = {};
  const formErrors: string[] = [];
  for (const { path, message } of error.issues) {
    if (path.length === 0) {
      formErrors.push(message);
      continue;
    }
    const [name, index, itemField] = path;
    const field =
      itemField === undefined
        ? String(name)
        : [name, index, itemField].map(String).join(".");
    fieldErrors[field] = [...(fieldErrors[field] ?? []), message];
  }
  return { fieldErrors, formErrors };
}

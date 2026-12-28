import { describe, expect, it, vi } from "vitest";
import { saveExpense } from "./saveExpense";

function expenseForm(values: Record<string, string | string[]> = {}): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({
    spentDate: "2026-12-27",
    amountYen: "1280",
    category: "food",
    memo: "",
    ...values,
  })) {
    for (const entry of [value].flat()) {
      data.append(name, entry);
    }
  }
  return data;
}

const saved = { record: { id: "expense-1" }, mediaError: null };

describe("saveExpense", () => {
  it("選んだねこ・通院をすべて送り、空にしたメモは null で送る", async () => {
    const save = vi.fn(async () => saved);

    const state = await saveExpense(
      expenseForm({
        category: "hospital",
        catIds: ["cat-1", "cat-2"],
        hospitalVisitIds: ["visit-1", "visit-2"],
      }),
      save,
    );

    expect(save).toHaveBeenCalledWith({
      spentDate: "2026-12-27",
      amountYen: 1280,
      category: "HOSPITAL",
      catIds: ["cat-1", "cat-2"],
      hospitalVisitIds: ["visit-1", "visit-2"],
      memo: null,
      mediaAssetIds: undefined,
    });
    expect(state.savedRecordId).toBe("expense-1");
  });

  it("ねこ・通院を選ばなければ、編集で外れるよう空の配列を送る", async () => {
    const save = vi.fn(async () => saved);

    await saveExpense(expenseForm(), save);

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ catIds: [], hospitalVisitIds: [] }),
    );
  });

  it("金額がなければ送らず、項目のエラーにする", async () => {
    const save = vi.fn(async () => saved);

    const state = await saveExpense(expenseForm({ amountYen: "" }), save);

    expect(save).not.toHaveBeenCalled();
    expect(state.fieldErrors?.amountYen).toEqual(["金額を入力してください"]);
  });
});

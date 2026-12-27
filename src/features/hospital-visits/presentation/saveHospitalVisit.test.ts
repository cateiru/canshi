import { describe, expect, it, vi } from "vitest";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { saveHospitalVisit } from "./saveHospitalVisit";

function visitForm(values: Record<string, string> = {}): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({
    symptomId: "",
    visitedDate: "2026-12-27",
    visitedTime: "10:00",
    reason: "健診",
    expenseAmountYen: "",
    diagnosis: "",
    examinationResults: "",
    treatment: "",
    nextVisitDate: "",
    nextVisitTime: "",
    memo: "",
    ...values,
  })) {
    data.set(name, value);
  }
  return data;
}

const saved = { record: { id: "visit-1" }, mediaError: null };

describe("saveHospitalVisit", () => {
  it("空にした項目は null で送る。病院代の null は、支出記録を削除する", async () => {
    const save = vi.fn(async () => saved);

    await saveHospitalVisit(visitForm(), save);

    expect(save).toHaveBeenCalledWith(
      {
        symptomId: null,
        visitedDate: "2026-12-27",
        visitedTime: "10:00",
        reason: "健診",
        expenseAmountYen: null,
        diagnosis: null,
        examinationResults: null,
        treatment: null,
        nextVisitDate: null,
        nextVisitTime: null,
        memo: null,
        mediaAssetIds: undefined,
      },
      undefined,
    );
  });

  it("もうある支出記録と紐付けたら、病院代を送らない。写真だけ失敗した後の再送信で削除されるため", async () => {
    const save = vi.fn(async () => saved);

    await saveHospitalVisit(
      visitForm({ linkExpenseRecordId: "expense-1" }),
      save,
    );

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ expenseAmountYen: undefined }),
      "expense-1",
    );
    expect(save).toHaveBeenCalledWith(
      expect.not.objectContaining({ linkExpenseRecordId: expect.anything() }),
      "expense-1",
    );
  });

  it("紐付ける支出記録のエラーは、入力欄がないためフォーム全体のエラーにする", async () => {
    const state = await saveHospitalVisit(visitForm(), async () => {
      throw new GraphqlRequestError(
        "入力を確かめてください",
        "BAD_USER_INPUT",
        {
          linkExpenseRecordId: ["紐付ける支出記録が見つかりませんでした"],
        },
      );
    });

    expect(state.formError).toBe("紐付ける支出記録が見つかりませんでした");
  });
});

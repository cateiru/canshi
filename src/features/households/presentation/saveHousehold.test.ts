import { describe, expect, it, vi } from "vitest";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { saveHouseholdName, saveNewHousehold } from "./saveHousehold";

function formDataOf(name: string) {
  const formData = new FormData();
  formData.set("name", name);
  return formData;
}

const forbidden = async () => {
  throw new GraphqlRequestError("オーナーだけが変えられます", "FORBIDDEN");
};

describe("saveNewHousehold", () => {
  it.each([
    ["settings", "/settings/households/house-1"],
    ["cats", "/cats"],
  ] as const)(
    "%s から作成したら、%s へ移る",
    async (destination, redirectTo) => {
      const create = vi.fn(async () => "house-1");

      const state = await saveNewHousehold(
        destination,
        formDataOf(" わが家 "),
        create,
      );

      expect(create.mock.calls).toEqual([[{ name: "わが家" }]]);
      expect(state).toEqual({ redirectTo });
    },
  );

  it("名前がなければ、送らずにエラーを返す", async () => {
    const create = vi.fn(async () => "house-1");

    expect(await saveNewHousehold("cats", formDataOf(" "), create)).toEqual({
      fieldErrors: { name: ["家の名前を入力してください"] },
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("サーバーが断ったら、理由を返す", async () => {
    expect(
      await saveNewHousehold("cats", formDataOf("わが家"), forbidden),
    ).toEqual({ formError: "オーナーだけが変えられます" });
  });
});

describe("saveHouseholdName", () => {
  it("保存できたら、画面を移らず、エラーのない状態を返す", async () => {
    const update = vi.fn(async () => {});

    expect(await saveHouseholdName(formDataOf("わが家"), update)).toEqual({});
    expect(update.mock.calls).toEqual([[{ name: "わが家" }]]);
  });

  it("名前が長すぎるか、サーバーが断ったら、理由を返す", async () => {
    expect(
      await saveHouseholdName(formDataOf("あ".repeat(51)), forbidden),
    ).toEqual({
      fieldErrors: { name: ["家の名前は50文字以内で入力してください"] },
    });
    expect(await saveHouseholdName(formDataOf("わが家"), forbidden)).toEqual({
      formError: "オーナーだけが変えられます",
    });
  });
});

import { describe, expect, it, vi } from "vitest";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { saveCatProfile, saveMemorial, saveNewCat } from "./saveCat";

function formDataOf(values: Record<string, string>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries(values)) {
    formData.set(name, value);
  }
  return formData;
}

const VALUES = {
  name: "たま",
  sex: "female",
  birthDatePrecision: "month",
  birthYear: "2020",
  birthMonth: "5",
  breed: "",
  adoptedAt: "",
  neuterStatus: "",
  coatColor: "dark_brown",
};
const INPUT = {
  name: "たま",
  sex: "FEMALE",
  birthDatePrecision: "MONTH",
  birthDate: "2020-05-01",
  // 空にした項目は、編集で変わらないままにならないよう null で送る
  breed: null,
  adoptedAt: null,
  neuterStatus: null,
  coatColor: "DARK_BROWN",
};

describe("saveNewCat", () => {
  it("選んだ家に登録し、登録した猫の詳細へ移る", async () => {
    const create = vi.fn(async () => "cat-1");

    const state = await saveNewCat(
      formDataOf({ ...VALUES, householdId: "house-1" }),
      create,
    );

    expect(create.mock.calls).toEqual([[{ ...INPUT, householdId: "house-1" }]]);
    expect(state).toEqual({ redirectTo: "/cats/cat-1" });
  });

  it("入力エラーでは送らず、家とプロフィールのエラーを一緒に出し、選んだものを返す", async () => {
    const create = vi.fn(async () => "cat-1");

    const state = await saveNewCat(
      formDataOf({ ...VALUES, birthMonth: "", neuterStatus: "neutered" }),
      create,
    );

    expect(create).not.toHaveBeenCalled();
    expect(state).toEqual({
      fieldErrors: {
        birthMonth: ["生まれた月を選択してください"],
        householdId: ["家を選択してください"],
      },
      submittedBirthDate: {
        precision: "month",
        birthDate: undefined,
        birthYear: "2020",
        birthMonth: "",
      },
      submittedChoices: {
        sex: "female",
        neuterStatus: "neutered",
        coatColor: "dark_brown",
      },
    });
  });

  it("サーバーが断ったときも、理由と一緒に選んだものを返す", async () => {
    const fieldErrors = { householdId: ["所属している家を選択してください"] };

    const state = await saveNewCat(
      formDataOf({ ...VALUES, householdId: "house-2" }),
      async () => {
        throw new GraphqlRequestError("入力エラー", "BAD_INPUT", fieldErrors);
      },
    );

    expect(state).toMatchObject({
      fieldErrors,
      submittedChoices: { coatColor: "dark_brown" },
    });
  });
});

describe("saveCatProfile", () => {
  it.each([
    ["変えなければ省略する", { profileImageAction: "keep" }, {}],
    [
      "選び直したら ID を送る",
      { profileImageAction: "set", profileImageAssetId: "asset-1" },
      { profileImageId: "asset-1" },
    ],
    [
      "外したら null を送る",
      { profileImageAction: "remove" },
      { profileImageId: null },
    ],
  ])("プロフィール画像は、%s", async (_name, image, expected) => {
    const update = vi.fn(async () => ({ mediaError: null }));

    const state = await saveCatProfile(
      "cat-1",
      formDataOf({ ...VALUES, ...image }),
      update,
    );

    expect(update.mock.calls).toEqual([[{ ...INPUT, ...expected }]]);
    expect(state).toEqual({ redirectTo: "/cats/cat-1" });
  });

  it("画像だけ保存できなかったときは、理由を出して画面に残る", async () => {
    const state = await saveCatProfile(
      "cat-1",
      formDataOf(VALUES),
      async () => ({
        mediaError: { message: "画像を保存できませんでした" },
      }),
    );

    expect(state).toMatchObject({
      formError: "画像を保存できませんでした",
      submittedBirthDate: { birthYear: "2020" },
      submittedChoices: { coatColor: "dark_brown" },
    });
    expect(state.redirectTo).toBeUndefined();
  });
});

describe("saveMemorial", () => {
  const cat = { id: "cat-1", birthDate: "2020-05-01", adoptedAt: null };

  it("選んだ日で保存し、猫の詳細へ移る", async () => {
    const memorialize = vi.fn(async () => {});

    expect(
      await saveMemorial(
        cat,
        formDataOf({ memorialDate: "2026-01-02" }),
        memorialize,
      ),
    ).toEqual({ redirectTo: "/cats/cat-1" });
    expect(memorialize.mock.calls).toEqual([["2026-01-02"]]);
  });

  it("生年月日より前の日付では送らない", async () => {
    const memorialize = vi.fn(async () => {});

    expect(
      await saveMemorial(
        cat,
        formDataOf({ memorialDate: "2020-04-30" }),
        memorialize,
      ),
    ).toEqual({
      fieldErrors: { memorialDate: ["生年月日より前の日付は選べません"] },
    });
    expect(memorialize).not.toHaveBeenCalled();
  });
});

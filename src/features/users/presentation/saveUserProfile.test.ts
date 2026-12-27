import { describe, expect, it, vi } from "vitest";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { saveUserProfile } from "./saveUserProfile";

function formDataOf(fields: Record<string, string>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    formData.set(name, value);
  }
  return formData;
}

const saved = async () => ({ mediaError: null });

describe("saveUserProfile", () => {
  it.each([
    ["変えなければ省略する", { profileImageAction: "keep" }, undefined],
    [
      "選び直したら ID を送る",
      { profileImageAction: "set", profileImageAssetId: "asset-1" },
      "asset-1",
    ],
    ["外したら null を送る", { profileImageAction: "remove" }, null],
  ])("アイコンは、%s", async (_name, image, iconImageId) => {
    const update = vi.fn(saved);

    expect(
      await saveUserProfile(formDataOf({ name: " たろう ", ...image }), update),
    ).toEqual({ redirectTo: "/settings/account" });
    expect(update).toHaveBeenCalledWith({ name: "たろう", iconImageId });
  });

  it("名前の誤りは、送らずに入力した名前と一緒に返す", async () => {
    const update = vi.fn(saved);

    expect(await saveUserProfile(formDataOf({ name: " " }), update)).toEqual({
      fieldErrors: { name: ["名前を入力してください"] },
      submittedName: " ",
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("アイコンだけ保存できなかったときは、理由を出して画面に残る", async () => {
    expect(
      await saveUserProfile(formDataOf({ name: "じろう" }), async () => ({
        mediaError: { message: "画像を保存できませんでした" },
      })),
    ).toEqual({
      formError: "画像を保存できませんでした",
      submittedName: "じろう",
    });
  });

  it("サーバーが断ったときは、理由を出して画面に残る", async () => {
    expect(
      await saveUserProfile(formDataOf({ name: "じろう" }), async () => {
        throw new GraphqlRequestError("通信できませんでした", "NETWORK_ERROR");
      }),
    ).toEqual({ formError: "通信できませんでした", submittedName: "じろう" });
  });
});

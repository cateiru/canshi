import { describe, expect, it, vi } from "vitest";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { saveNotificationSettings } from "./saveNotificationSettings";

function formDataOf(values: Record<string, string>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries({
    shampooElapsedMonths: "2",
    weightMeasurementDays: "14",
    ...values,
  })) {
    formData.set(name, value);
  }
  return formData;
}

describe("saveNotificationSettings", () => {
  it("チェックを外した項目と掃除対象も、オフとして送る", async () => {
    const update = vi.fn(async () => {});

    const state = await saveNotificationSettings(
      formDataOf({ birthdayYearlyEnabled: "on", cleaningEnabled_t1: "on" }),
      ["t1", "t2"],
      update,
    );

    expect(state).toEqual({});
    expect(update.mock.calls).toEqual([
      [
        {
          birthdayYearlyEnabled: true,
          birthdayHalfYearEnabled: false,
          daysMilestoneEnabled: false,
          shampooElapsedEnabled: false,
          shampooElapsedMonths: 2,
          weightMeasurementEnabled: false,
          weightMeasurementDays: 14,
          symptomOngoingEnabled: false,
          cleaningTargets: [
            { cleaningTargetId: "t1", enabled: true },
            { cleaningTargetId: "t2", enabled: false },
          ],
        },
      ],
    ]);
  });

  it("入力が正しくなければ、送らずに項目ごとのエラーを返す", async () => {
    const update = vi.fn(async () => {});

    expect(
      await saveNotificationSettings(
        formDataOf({ shampooElapsedMonths: "0" }),
        [],
        update,
      ),
    ).toEqual({
      fieldErrors: {
        shampooElapsedMonths: [
          "シャンプーの経過月数は0より大きい値を入力してください",
        ],
      },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("開いているあいだに掃除対象がなくなっていたら、フォームのエラーにする", async () => {
    const message = "掃除対象が見つかりませんでした";

    expect(
      await saveNotificationSettings(formDataOf({}), ["t1"], async () => {
        throw new GraphqlRequestError("入力を確かめてください", "INVALID", {
          cleaningTargets: [message],
        });
      }),
    ).toEqual({ formError: message });
  });
});

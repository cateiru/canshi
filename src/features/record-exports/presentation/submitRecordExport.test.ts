import { describe, expect, it, vi } from "vitest";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { submitRecordExport } from "./submitRecordExport";

function formData(recordTypes: string[], includeMedia = false) {
  const data = new FormData();
  for (const type of recordTypes) {
    data.append("recordTypes", type);
  }
  if (includeMedia) {
    data.set("includeMedia", "on");
  }
  return data;
}

describe("submitRecordExport", () => {
  it("選んだ記録の種類を GraphQL の値にして依頼し、できたことを知らせる", async () => {
    const request = vi.fn(async (_input: unknown) => {});
    expect(
      await submitRecordExport(
        formData(["hospitalVisit", "poop"], true),
        request,
      ),
    ).toEqual({ message: expect.stringContaining("出力を始めました") });
    expect(request).toHaveBeenCalledWith({
      recordTypes: ["POOP", "HOSPITAL_VISIT"],
      includeMedia: true,
    });
  });

  it("記録を選んでいなければ依頼しない", async () => {
    const request = vi.fn();
    const { fieldErrors } = await submitRecordExport(formData([]), request);
    expect(fieldErrors?.recordTypes).toEqual([
      "出力する記録を 1 つ以上選んでください",
    ]);
    expect(request).not.toHaveBeenCalled();
  });

  it("断られたら、理由をフォーム全体のエラーにする", async () => {
    expect(
      await submitRecordExport(formData(["poop"]), async () => {
        throw new GraphqlRequestError("処理中の出力があります", "CONFLICT");
      }),
    ).toEqual({ formError: "処理中の出力があります" });
  });
});

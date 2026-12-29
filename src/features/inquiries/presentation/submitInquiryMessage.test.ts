import { describe, expect, it, vi } from "vitest";
import { INQUIRY_MESSAGE_MAX_LENGTH } from "@/domain/inquiries/schema";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { submitInquiryMessage } from "./submitInquiryMessage";

function formDataOf(body: string) {
  const formData = new FormData();
  formData.set("body", body);
  return formData;
}

describe("submitInquiryMessage", () => {
  it("前後の空白を除いて送り、送った後に移る先を返す", async () => {
    const send = vi.fn(async () => ({ redirectTo: "/contact/inquiry-1" }));

    expect(
      await submitInquiryMessage(formDataOf("  使い方を教えて  "), send),
    ).toEqual({ redirectTo: "/contact/inquiry-1" });
    expect(send).toHaveBeenCalledWith({ body: "使い方を教えて" });
  });

  it.each([
    ["空", "  ", "内容を入力してください"],
    [
      "長すぎる",
      "あ".repeat(INQUIRY_MESSAGE_MAX_LENGTH + 1),
      `内容は${INQUIRY_MESSAGE_MAX_LENGTH}文字以内で入力してください`,
    ],
  ])("内容が%sときは送らない", async (_name, body, message) => {
    const send = vi.fn(async () => ({}));

    expect(await submitInquiryMessage(formDataOf(body), send)).toEqual({
      fieldErrors: { body: [message] },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("サーバーが断ったときは、理由を返す", async () => {
    expect(
      await submitInquiryMessage(formDataOf("続き"), async () => {
        throw new GraphqlRequestError(
          "短い時間に送りすぎました",
          "RATE_LIMITED",
        );
      }),
    ).toEqual({ formError: "短い時間に送りすぎました" });
  });
});

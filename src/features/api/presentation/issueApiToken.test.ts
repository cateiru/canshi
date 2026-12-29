import { describe, expect, it, vi } from "vitest";
import { API_TOKEN_EXPIRATIONS } from "@/domain/api/apiToken";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { issueApiToken } from "./issueApiToken";

const ISSUED = { token: "canshi_token", expiresAt: null };

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    data.set(name, value);
  }
  return data;
}

describe("issueApiToken", () => {
  it("選んだ有効期限を GraphQL の値にして送り、発行したトークンを返す", async () => {
    const create = vi.fn(async (_input: unknown) => ISSUED);
    for (const expiration of API_TOKEN_EXPIRATIONS) {
      expect(
        await issueApiToken(formData({ name: " 体重計 ", expiration }), create),
      ).toEqual({ issued: ISSUED });
    }
    expect(create.mock.calls.map(([input]) => input)).toEqual(
      ["ONE_DAY", "SEVEN_DAYS", "THIRTY_DAYS", "NINETY_DAYS", "NEVER"].map(
        (expiration) => ({
          name: "体重計",
          expiration,
          canWrite: false,
        }),
      ),
    );
  });

  it.each([
    [{ name: " ", expiration: "7d" }, "name"],
    [{ name: "あ".repeat(51), expiration: "7d" }, "name"],
    [{ name: "トークン", expiration: "365d" }, "expiration"],
    [{ name: "トークン" }, "expiration"],
  ])("入力が正しくなければ送らない（%o）", async (values, field) => {
    const create = vi.fn();
    const { fieldErrors } = await issueApiToken(
      formData(values as Record<string, string>),
      create,
    );
    expect(fieldErrors).toHaveProperty(field);
    expect(create).not.toHaveBeenCalled();
  });

  it("「書く」にチェックを入れたときだけ、書き込みを許可する", async () => {
    const create = vi.fn(async (_input: unknown) => ISSUED);
    await issueApiToken(
      formData({ name: "体重計", expiration: "7d", canWrite: "on" }),
      create,
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ canWrite: true }),
    );
  });

  it("サーバーに断られたら、理由を表示する", async () => {
    expect(
      await issueApiToken(
        formData({ name: "トークン", expiration: "7d" }),
        async () => {
          throw new GraphqlRequestError(
            "短い時間に集中しました",
            "RATE_LIMITED",
          );
        },
      ),
    ).toEqual({ formError: "短い時間に集中しました" });
  });
});

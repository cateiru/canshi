import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PERMISSIONS,
  PERMISSIONS_FIELD_NAME,
} from "@/features/external-access/domain/permissionRules";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { API_TOKEN_EXPIRATIONS } from "../domain/apiToken";
import { issueApiToken } from "./issueApiToken";

const TREE = { households: [], catalogOperations: [] };
const ISSUED = { token: "canshi_token", expiresAt: null };

function formData(values: Record<string, string>) {
  const data = new FormData();
  data.set(PERMISSIONS_FIELD_NAME, JSON.stringify(DEFAULT_PERMISSIONS));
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
        await issueApiToken(
          formData({ name: " 体重計 ", expiration }),
          TREE,
          create,
        ),
      ).toEqual({ issued: ISSUED });
    }
    expect(create.mock.calls.map(([input]) => input)).toEqual(
      ["ONE_DAY", "SEVEN_DAYS", "THIRTY_DAYS", "NINETY_DAYS", "NEVER"].map(
        (expiration) => ({
          name: "体重計",
          expiration,
          permissions: { households: [], catalogOperations: [] },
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
      TREE,
      create,
    );
    expect(fieldErrors).toHaveProperty(field);
    expect(create).not.toHaveBeenCalled();
  });

  it("範囲を断られたら、フォーム全体のエラーにする", async () => {
    expect(
      await issueApiToken(
        formData({ name: "トークン", expiration: "7d" }),
        TREE,
        async () => {
          throw new GraphqlRequestError("入力が正しくありません", "BAD_INPUT", {
            permissions: ["範囲を保存できませんでした"],
          });
        },
      ),
    ).toEqual({ formError: "範囲を保存できませんでした" });
  });
});

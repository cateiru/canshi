// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteAuth0Users } from "./auth0Users";

const config = {
  domain: "tenant.example.com",
  discoveryUrl: "https://tenant.example.com/.well-known/openid-configuration",
  clientId: "client-id",
  clientSecret: "client-secret",
};

const fetchMock = vi.fn<typeof fetch>();

/** 送ったリクエストの一覧。`<メソッド> <URL>` にする */
const requests = () =>
  fetchMock.mock.calls.map(([url, init]) => `${init?.method} ${url}`);

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function respondWith(...responses: Response[]) {
  for (const response of responses) {
    fetchMock.mockResolvedValueOnce(response);
  }
}

const token = () => Response.json({ access_token: "management-token" });

describe("deleteAuth0Users", () => {
  it("メールアドレスで探した、ログインに使う接続のユーザーだけを消す", async () => {
    respondWith(
      token(),
      Response.json([
        { user_id: "email|1", identities: [{ connection: "email" }] },
        { user_id: "google|2", identities: [{ connection: "google-oauth2" }] },
      ]),
      new Response(null, { status: 204 }),
    );

    await deleteAuth0Users(config, "Neko+1@example.com");

    expect(requests()).toEqual([
      "POST https://tenant.example.com/oauth/token",
      "GET https://tenant.example.com/api/v2/users-by-email?email=neko%2B1%40example.com",
      "DELETE https://tenant.example.com/api/v2/users/email%7C1",
    ]);
    expect(
      Object.fromEntries(fetchMock.mock.calls[0][1]?.body as URLSearchParams),
    ).toEqual({
      grant_type: "client_credentials",
      client_id: "client-id",
      client_secret: "client-secret",
      audience: "https://tenant.example.com/api/v2/",
    });
    expect(fetchMock.mock.calls[2][1]?.headers).toMatchObject({
      Authorization: "Bearer management-token",
    });
  });

  it("ユーザーがいなければ、何も消さない", async () => {
    respondWith(token(), Response.json([]));
    await deleteAuth0Users(config, "neko@example.com");
    expect(requests()).toHaveLength(2);
  });

  it.each([
    ["トークンを受け取れない", [new Response("", { status: 403 })]],
    ["トークンがない", [Response.json({})]],
    ["ユーザーを探せない", [token(), new Response("", { status: 429 })]],
    [
      "ユーザーを消せない",
      [
        token(),
        Response.json([
          { user_id: "email|1", identities: [{ connection: "email" }] },
        ]),
        new Response("", { status: 500 }),
      ],
    ],
  ])("%sときは、メールアドレスを含まない例外を投げる", async (_, responses) => {
    respondWith(...responses);
    const error = await deleteAuth0Users(config, "neko@example.com").catch(
      (thrown: unknown) => thrown,
    );
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).not.toContain("neko");
  });
});

// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiAccessLogs, apiTokens, type User, users } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { createApiToken, recordApiAccess } from "../application/mutations";
import { findApiTokenAccess } from "../infrastructure/queries";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const NOW = new Date("2026-12-24T00:00:00Z");

let db: TestDb;
let queries: string[];
let user: User;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
});
afterEach(() => {
  vi.useRealTimers();
});

const TOKEN = "id name expiresAt isExpired lastUsedAt createdAt canWrite";

const create = (input: object = {}, options: object = {}, as = user) =>
  executeGraphql(
    as,
    `mutation ($input: CreateApiTokenInput!) {
      createApiToken(input: $input) { token apiToken { ${TOKEN} } }
    }`,
    {
      input: {
        name: "バックアップ",
        expiration: "THIRTY_DAYS",
        canWrite: true,
        ...input,
      },
    },
    options,
  );
const update = (id: string, input: object) =>
  executeGraphql(
    user,
    `mutation ($id: ID!, $input: UpdateApiTokenInput!) {
      updateApiToken(id: $id, input: $input) { apiToken { ${TOKEN} } }
    }`,
    { id, input },
  );
const remove = (id: string) =>
  executeGraphql(user, "mutation ($id: ID!) { deleteApiToken(id: $id) }", {
    id,
  });
const list = async () =>
  (await executeGraphql(user, `{ viewer { apiTokens { ${TOKEN} } } }`)).data
    .viewer.apiTokens;

const ACCESS = {
  method: "GET",
  path: "/api/v1/cats",
  status: 200,
  ipAddress: null,
  userAgent: null,
};

const insertOthers = () =>
  createApiToken(
    "user-2",
    { name: "ほかの人", expiration: "none", canWrite: false },
    TEST_D1,
  );

describe("API トークンを発行する", () => {
  it("発行したときにだけトークンを返し、選んだ権限で使える", async () => {
    const { data } = await create();
    const { token, apiToken } = data.createApiToken;

    expect(token).toMatch(/^canshi_[\w-]{43}$/);
    expect(apiToken).toEqual({
      id: expect.any(String),
      name: "バックアップ",
      expiresAt: "2027-01-23T00:00:00.000Z",
      isExpired: false,
      lastUsedAt: null,
      createdAt: expect.any(String),
      canWrite: true,
    });
    expect(await findApiTokenAccess(token, TEST_D1)).toMatchObject({
      userId: "user-1",
      canWrite: true,
    });
    expect(JSON.stringify(await list())).not.toContain(token);
  });

  it("期限なしにもできる", async () => {
    const { data } = await create({ expiration: "NEVER" });
    expect(data.createApiToken.apiToken.expiresAt).toBeNull();
  });

  it("書き込みを許可すると書かなければ、読み取りだけのトークンにする", async () => {
    for (const canWrite of [undefined, null, false]) {
      const { data } = await create({ canWrite });
      expect(data.createApiToken.apiToken.canWrite).toBe(false);
    }
  });

  it("細かい範囲を選ぶ前の画面からは、発行も変更もせず、読み込み直すよう案内する", async () => {
    const permissions = { households: [] };
    const created = await create({ permissions });
    const updated = await executeGraphql(
      user,
      `mutation ($permissions: AccessPermissionsInput!) {
        updateApiTokenPermissions(id: "token", permissions: $permissions) {
          apiToken { id }
        }
      }`,
      { permissions },
    );
    for (const { errors } of [created, updated]) {
      expect(errors?.[0].extensions).toMatchObject({
        code: "BAD_USER_INPUT",
        fieldErrors: {
          permissions: [expect.stringContaining("ページを読み込み直して")],
        },
      });
    }
    expect(await db.select().from(apiTokens)).toEqual([]);
  });

  it("名前の誤りは、画面と同じ文言で返す", async () => {
    const unnamed = await create({ name: " " });
    expect(unnamed.errors?.[0].extensions).toMatchObject({
      code: "BAD_USER_INPUT",
      fieldErrors: { name: ["トークンの名前を入力してください"] },
    });
    expect(await db.select().from(apiTokens)).toEqual([]);
  });

  it("短い時間に集中したら断る", async () => {
    const result = await create(
      {},
      {
        env: {
          ACTION_RATE_LIMITER: { limit: async () => ({ success: false }) },
        },
      },
    );
    expect(errorCodeOf(result)).toBe("RATE_LIMITED");
    expect(await db.select().from(apiTokens)).toEqual([]);
  });
});

describe("発行した API トークン", () => {
  it("自分のものだけを、新しい順に返す", async () => {
    await insertOthers();
    const first = (await create({ expiration: "ONE_DAY" })).data.createApiToken;
    const second = (await create({ name: "2 つ目" })).data.createApiToken;
    await recordApiAccess(first.apiToken.id, ACCESS, NOW, TEST_D1);
    vi.setSystemTime(new Date("2026-12-26T00:00:00Z"));

    queries.length = 0;
    expect(await list()).toEqual([
      second.apiToken,
      { ...first.apiToken, isExpired: true, lastUsedAt: NOW.toISOString() },
    ]);
    expect(queries).toHaveLength(1);
  });

  it("1 つを読む。ほかのユーザーのものは、存在しないものと同じエラーにする", async () => {
    const { apiToken } = (await create()).data.createApiToken;
    const read = (id: string) =>
      executeGraphql(
        user,
        `query ($id: ID!) { apiToken(id: $id) { ${TOKEN} } }`,
        {
          id,
        },
      );
    expect((await read(apiToken.id)).data.apiToken).toEqual(apiToken);
    const [others, missing] = [
      await read((await insertOthers()).id),
      await read("missing"),
    ];
    expect(errorCodeOf(others)).toBe("NOT_FOUND");
    expect(others.errors?.[0].message).toBe(missing.errors?.[0].message);
  });

  it("権限を変えられる。省略したときは変えない", async () => {
    const { apiToken, token } = (await create()).data.createApiToken;
    for (const input of [{ canWrite: false }, {}, { canWrite: null }]) {
      const { data } = await update(apiToken.id, input);
      expect(data.updateApiToken.apiToken).toEqual({
        ...apiToken,
        canWrite: false,
      });
    }
    expect((await findApiTokenAccess(token, TEST_D1))?.canWrite).toBe(false);
  });

  it("前の版の API のトークンは、権限を変えられず、発行し直すよう案内する", async () => {
    const { apiToken } = (await create()).data.createApiToken;
    await db.update(apiTokens).set({ canWrite: null });
    expect(await list()).toEqual([{ ...apiToken, canWrite: null }]);
    const result = await update(apiToken.id, { canWrite: true });
    expect(errorCodeOf(result)).toBe("BAD_USER_INPUT");
    expect(result.errors?.[0].message).toContain(
      "新しいトークンを発行してください",
    );
  });

  it("削除すると、トークンは使えなくなり、アクセスの履歴も消える", async () => {
    const { apiToken, token } = (await create()).data.createApiToken;
    await recordApiAccess(apiToken.id, ACCESS, NOW, TEST_D1);
    expect((await remove(apiToken.id)).data.deleteApiToken).toBe(apiToken.id);
    expect(await findApiTokenAccess(token, TEST_D1)).toBeNull();
    expect(await db.select().from(apiAccessLogs)).toEqual([]);
  });

  it("ほかのユーザーのものは、変えることも消すこともできない", async () => {
    const { id, token } = await insertOthers();
    expect(errorCodeOf(await update(id, { canWrite: true }))).toBe("NOT_FOUND");
    expect(errorCodeOf(await remove(id))).toBe("NOT_FOUND");
    expect((await findApiTokenAccess(token, TEST_D1))?.canWrite).toBe(false);
  });
});

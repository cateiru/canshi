// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cats,
  householdMembers,
  households,
  loginSessions,
  type User,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { createSession, getSession } from "@/infrastructure/auth/sessions";
import { errorCodeOf, executeGraphql } from "@/testing/graphql/executeGraphql";
import { insertHouseholds } from "@/testing/graphql/fixtures";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const auth0 = vi.hoisted(() => ({ deleteAuth0Users: vi.fn() }));
vi.mock("@/infrastructure/auth/auth0Users", () => auth0);

const AUTH0 = {
  AUTH0_DOMAIN: "canshi-test.jp.auth0.com",
  AUTH0_CLIENT_ID: "client-id",
  AUTH0_CLIENT_SECRET: "secret",
};

let db: TestDb;
let queries: string[];
let user: User;
let session: Awaited<ReturnType<typeof createSession>>;
const end = vi.fn();

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  // 公開するまでは、管理者だけが使える（`canDeleteAccount`）
  user = { ...(await insertHouseholds(db)).user, role: "admin" };
  // 自分だけの家と、ほかの人の家にも入れる
  await db.insert(households).values({ id: "solo", name: "自分だけの家" });
  await db.insert(householdMembers).values([
    { householdId: "solo", userId: "user-1", role: "owner" },
    { householdId: "house-2", userId: "user-1", role: "member" },
  ]);
  await db.insert(cats).values({
    id: "solo-cat",
    name: "ひとり",
    sex: "male",
    householdId: "solo",
  });
  session = await createSession("user-1", undefined, TEST_D1);
  end.mockReset();
  auth0.deleteAuth0Users.mockReset().mockResolvedValue(undefined);
});

const execute = (query: string, variables?: Record<string, unknown>) =>
  executeGraphql(user, query, variables, {
    env: AUTH0,
    session: { id: session.id, end },
  });

const PLAN = `{
  viewer {
    accountDeletion {
      version
      households {
        action
        household { id name cats { id name } }
        successorCandidates { userId name iconMediaAssetId }
      }
    }
  }
}`;

const readPlan = async () => (await execute(PLAN)).data.viewer.accountDeletion;

const DELETE_ACCOUNT = `mutation ($input: DeleteAccountInput!) {
  deleteAccount(input: $input) { redirectTo }
}`;

const SUCCESSORS = [{ householdId: "house-1", userId: "family" }];

async function deleteAccount(input: object = {}) {
  const { version } = await readPlan();
  return execute(DELETE_ACCOUNT, {
    input: { version, successors: SUCCESSORS, ...input },
  });
}

const countHouseholds = async () => (await db.select().from(households)).length;

describe("アカウントの削除の前に見せる内容", () => {
  it("入っている家ごとに、扱い・ねこ・次のオーナーに選べる人を返す", async () => {
    expect(await readPlan()).toEqual({
      version: expect.any(String),
      households: [
        {
          action: "DELETE",
          household: {
            id: "solo",
            name: "自分だけの家",
            cats: [{ id: "solo-cat", name: "ひとり" }],
          },
          successorCandidates: [],
        },
        {
          action: "TRANSFER",
          household: expect.objectContaining({ id: "house-1" }),
          successorCandidates: [
            { userId: "family", name: "家族", iconMediaAssetId: null },
          ],
        },
        {
          action: "LEAVE",
          household: expect.objectContaining({ id: "house-2" }),
          successorCandidates: [],
        },
      ],
    });
  });

  it("家の数が増えても、D1 への往復は増えない", async () => {
    queries.length = 0;
    await execute(PLAN);
    const before = queries.length;
    await db
      .insert(households)
      .values([1, 2, 3].map((n) => ({ id: `more-${n}`, name: `家${n}` })));
    await db.insert(householdMembers).values(
      [1, 2, 3].map((n) => ({
        householdId: `more-${n}`,
        userId: "user-1",
        role: "owner" as const,
      })),
    );
    queries.length = 0;
    await execute(PLAN);
    expect(queries).toHaveLength(before);
  });
});

describe("アカウントの削除", () => {
  it("確かめた内容で削除し、この端末のログインを終わらせる", async () => {
    const { data, errors } = await deleteAccount();

    expect(errors).toBeUndefined();
    expect(data.deleteAccount.redirectTo).toContain(
      "https://canshi-test.jp.auth0.com/v2/logout",
    );
    expect(end).toHaveBeenCalledOnce();
    expect(await getSession(session.token, TEST_D1)).toBeNull();
    expect(await db.select().from(loginSessions)).toEqual([]);
    expect(auth0.deleteAuth0Users).toHaveBeenCalledOnce();
    expect(
      (await db.select().from(householdMembers)).map(
        ({ householdId, userId, role }) => [householdId, userId, role],
      ),
    ).toEqual([
      ["house-1", "family", "owner"],
      ["house-2", "user-2", "owner"],
    ]);
  });

  it("確かめた後に家が変わっていれば、CONFLICT にして何も消さない", async () => {
    const { version } = await readPlan();
    await db
      .insert(householdMembers)
      .values({ householdId: "solo", userId: "family" });
    const result = await execute(DELETE_ACCOUNT, {
      input: { version, successors: SUCCESSORS },
    });

    expect(errorCodeOf(result)).toBe("CONFLICT");
    expect(end).not.toHaveBeenCalled();
    expect(await countHouseholds()).toBe(3);
  });

  it("次のオーナーを選んでいなければ、入力のエラーにする", async () => {
    const result = await deleteAccount({ successors: [] });

    expect(errorCodeOf(result)).toBe("BAD_USER_INPUT");
    expect(result.errors?.[0].extensions.fieldErrors).toEqual({
      successors: ["次のオーナーを選んでください"],
    });
    expect(end).not.toHaveBeenCalled();
  });

  it("ログインの情報を消せなければ、文言を付けたエラーにして何も消さない", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    auth0.deleteAuth0Users.mockRejectedValue(new Error("Auth0 の詳細"));
    const result = await deleteAccount();

    expect(errorCodeOf(result)).toBe("INTERNAL_SERVER_ERROR");
    expect(result.errors?.[0].message).toBe(
      "アカウントを削除できませんでした。時間をおいて、もう一度お試しください",
    );
    expect(end).not.toHaveBeenCalled();
    expect(await countHouseholds()).toBe(3);
    log.mockRestore();
  });
});

describe("管理者ではないユーザー", () => {
  it("公開するまでは、見せる内容も読めず、削除もできない", async () => {
    const { version } = await readPlan();
    user = { ...user, role: "member" };

    expect(errorCodeOf(await execute(PLAN))).toBe("NOT_FOUND");
    const result = await execute(DELETE_ACCOUNT, {
      input: { version, successors: SUCCESSORS },
    });
    expect(errorCodeOf(result)).toBe("NOT_FOUND");
    expect(auth0.deleteAuth0Users).not.toHaveBeenCalled();
    expect(end).not.toHaveBeenCalled();
    expect(await countHouseholds()).toBe(3);
  });
});

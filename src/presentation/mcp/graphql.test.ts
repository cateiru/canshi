// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/db/schema";
import { createTestDb, TEST_D1 } from "@/db/testing/testDb";
import { DEFAULT_PERMISSIONS } from "@/domain/external-access/permissionRules";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { D1KvStore } from "@/infrastructure/mcp/d1KvStore";
import {
  getMcpPermissions,
  saveMcpPermissions,
} from "@/infrastructure/mcp/permissions";
import { recordMcpConnectionUsage } from "@/infrastructure/mcp/usages";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let queries: string[];
let user: User;

/** 同意画面で許可した接続（OAuth の grant）を入れる */
async function insertConnection(
  id: string,
  { userId = "user-1", clientId = `client-${id}`, createdAt = 0, ...grant },
) {
  await new D1KvStore(TEST_D1).put(
    `grant:${userId}:${id}`,
    JSON.stringify({
      id,
      clientId,
      userId,
      createdAt: Date.UTC(2026, 11, 20) / 1000 + createdAt,
      ...grant,
    }),
  );
}

beforeEach(async () => {
  const testDb = await createTestDb();
  queries = testDb.queries;
  ({ user } = await insertHouseholds(testDb.db));
  await insertConnection("chatgpt", {
    metadata: { clientName: "ChatGPT" },
    redirectUri: "https://chatgpt.com/connector/oauth/callback",
  });
  await insertConnection("unknown", {
    createdAt: 60,
    redirectUri: "com.example.app:/callback",
  });
  await insertConnection("others", { userId: "user-2" });
  queries.length = 0;
});

const PERMISSIONS = `permissions {
  households {
    householdId operations
    cats { catId readableRecordTypes writableRecordTypes }
  }
  catalogOperations
}`;
const CONNECTION = `id clientName app destination connectedAt lastUsedAt ${PERMISSIONS}`;
const NOTHING = { households: [], catalogOperations: [] };
const CHATGPT = {
  id: "chatgpt",
  clientName: "ChatGPT",
  app: "OPENAI",
  destination: "chatgpt.com",
  connectedAt: "2026-12-20T00:00:00.000Z",
  lastUsedAt: null,
  permissions: NOTHING,
};
const HOUSE = {
  householdId: "house-1",
  operations: ["HOUSEHOLD_INVITATION_READ"],
  cats: [
    {
      catId: "cat-1",
      readableRecordTypes: ["HOSPITAL_VISIT"],
      writableRecordTypes: ["HOSPITAL_VISIT"],
    },
  ],
};

const read = (id: string) =>
  executeGraphql(
    user,
    `query ($id: ID!) { aiConnection(id: $id) { ${CONNECTION} } }`,
    { id },
  );
const update = (id: string, permissions: object, as = user) =>
  executeGraphql(
    as,
    `mutation ($id: ID!, $permissions: AccessPermissionsInput!) {
      updateAiConnectionPermissions(id: $id, permissions: $permissions) {
        aiConnection { ${CONNECTION} }
      }
    }`,
    { id, permissions },
  );
const revoke = (id: string) =>
  executeGraphql(user, "mutation ($id: ID!) { revokeAiConnection(id: $id) }", {
    id,
  });

describe("AI のアプリとの接続", () => {
  it("自分の接続だけを新しい順に返し、クライアントの ID は返さない", async () => {
    await recordMcpConnectionUsage(
      "user-1",
      "chatgpt",
      TEST_D1,
      new Date("2026-12-21T00:00:00Z"),
    );
    const { data } = await executeGraphql(
      user,
      `{ viewer { aiConnections { ${CONNECTION} } } }`,
    );
    expect(data.viewer.aiConnections).toEqual([
      {
        id: "unknown",
        clientName: null,
        app: null,
        destination: "com.example.app:/callback",
        connectedAt: "2026-12-20T00:01:00.000Z",
        lastUsedAt: null,
        permissions: NOTHING,
      },
      { ...CHATGPT, lastUsedAt: "2026-12-21T00:00:00.000Z" },
    ]);
    expect(JSON.stringify(data)).not.toContain("client-");
  });

  it("範囲は、接続の数によらず 1 回で読む", async () => {
    await executeGraphql(
      user,
      `{ viewer { aiConnections { ${PERMISSIONS} } } }`,
    );
    expect(
      queries.filter((query) => query.includes("mcp_permissions")),
    ).toHaveLength(1);
    expect(
      queries.filter((query) => query.includes(`from "cats"`)),
    ).toHaveLength(1);
  });

  it("1 つを読む。ほかのユーザーのものは、存在しないものと同じエラーにする", async () => {
    expect((await read("chatgpt")).data.aiConnection).toEqual(CHATGPT);
    const [others, missing] = [await read("others"), await read("missing")];
    expect(errorCodeOf(others)).toBe("NOT_FOUND");
    expect(others.errors?.[0].message).toBe(missing.errors?.[0].message);
  });

  it("許可する範囲を変える。ほかの接続の範囲は変わらない", async () => {
    const { data } = await update("chatgpt", { households: [HOUSE] });
    expect(data.updateAiConnectionPermissions.aiConnection).toEqual({
      ...CHATGPT,
      permissions: { households: [HOUSE], catalogOperations: [] },
    });
    expect(
      await getMcpPermissions("user-1", "client-chatgpt", TEST_D1),
    ).toEqual({
      ...DEFAULT_PERMISSIONS,
      readableHouseholdIds: ["house-1"],
      readableCatIds: ["cat-1"],
      readableRecordTypes: { "cat-1": ["hospitalVisit"] },
      writableRecordTypes: { "cat-1": ["hospitalVisit"] },
      householdOperations: { "house-1": ["householdInvitation:read"] },
    });
    expect((await read("unknown")).data.aiConnection.permissions).toEqual(
      NOTHING,
    );
  });

  it("所属しなくなった家の範囲は、保存したままでも返さない", async () => {
    await saveMcpPermissions(
      "user-1",
      "client-chatgpt",
      {
        ...DEFAULT_PERMISSIONS,
        readableHouseholdIds: ["house-2"],
        readableCatIds: ["other"],
        catalogOperations: ["catalogFoodProduct:read"],
      },
      TEST_D1,
    );
    expect((await read("chatgpt")).data.aiConnection.permissions).toEqual(
      NOTHING,
    );
  });

  it("解除すると、範囲も消える", async () => {
    await update("chatgpt", { households: [HOUSE] });
    expect((await revoke("chatgpt")).data.revokeAiConnection).toBe("chatgpt");
    expect(errorCodeOf(await read("chatgpt"))).toBe("NOT_FOUND");
    expect(
      await getMcpPermissions("user-1", "client-chatgpt", TEST_D1),
    ).toEqual(DEFAULT_PERMISSIONS);
  });

  it("ほかのユーザーの接続は、変えることも解除することもできない", async () => {
    expect(errorCodeOf(await update("others", { households: [HOUSE] }))).toBe(
      "NOT_FOUND",
    );
    expect(errorCodeOf(await revoke("others"))).toBe("NOT_FOUND");
    expect(await getMcpPermissions("user-2", "client-others", TEST_D1)).toEqual(
      DEFAULT_PERMISSIONS,
    );
    expect(
      await new D1KvStore(TEST_D1).get("grant:user-2:others"),
    ).not.toBeNull();
  });
});

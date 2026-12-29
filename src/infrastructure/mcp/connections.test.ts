// @vitest-environment node

import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import { mcpConnectionUsages, mcpPermissions, users } from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import {
  getGrantClientId,
  getMcpClientSummaries,
  getUserMcpConnection,
  listUserMcpConnections,
  mcpClientSummaryKey,
  revokeUserMcpConnection,
} from "./connections";
import { D1KvStore } from "./d1KvStore";
import { recordMcpConnectionUsage } from "./usages";

// `src/features/auth/sessions.test.ts` と同様に `getDb` をテスト用の sql.js に差し替える
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

const NOW = new Date("2026-10-12T00:00:00Z");
const NOW_SECONDS = NOW.getTime() / 1000;

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  const SQL = await initSqlJs();
  db = drizzle(new SQL.Database()) as unknown as ReturnType<typeof getDb>;
  await migrate(db as unknown as ReturnType<typeof drizzle>, {
    migrationsFolder: "./drizzle",
  });
});

afterEach(() => {
  vi.useRealTimers();
});

/**
 * `@cloudflare/workers-oauth-provider`（1.2.4）の `completeAuthorization()` が保存するのと
 * 同じキー・形式で、クライアント・grant・アクセストークンを保存する
 */
async function seed() {
  const store = new D1KvStore(TEST_D1);
  await store.put(
    "client:client-chatgpt",
    JSON.stringify({
      clientId: "client-chatgpt",
      clientName: "ChatGPT",
      clientSecret: "secret-hash",
      redirectUris: ["https://chatgpt.com/connector/oauth/callback"],
    }),
  );
  await store.put(
    "client:client-noname",
    JSON.stringify({ clientId: "client-noname", redirectUris: [] }),
  );
  const grants = [
    {
      key: "grant:user-1:grant_old-1",
      value: {
        id: "grant_old-1",
        clientId: "client-chatgpt",
        userId: "user-1",
        scope: [],
        metadata: {},
        encryptedProps: "encrypted",
        createdAt: NOW_SECONDS - 3600,
        redirectUri: "https://chatgpt.com/connector/oauth/callback",
        refreshTokenId: "refresh-hash",
      },
    },
    {
      key: "grant:user-1:grantNew2",
      value: {
        id: "grantNew2",
        clientId: "client-noname",
        userId: "user-1",
        scope: [],
        metadata: {},
        encryptedProps: "encrypted",
        createdAt: NOW_SECONDS - 60,
      },
    },
    {
      key: "grant:user-1:grantExpired",
      value: {
        id: "grantExpired",
        clientId: "client-chatgpt",
        userId: "user-1",
        scope: [],
        metadata: {},
        encryptedProps: "encrypted",
        createdAt: NOW_SECONDS - 7200,
        expiresAt: NOW_SECONDS - 1,
      },
    },
    {
      key: "grant:user-2:grantOther",
      value: {
        id: "grantOther",
        clientId: "client-chatgpt",
        userId: "user-2",
        scope: [],
        metadata: {},
        encryptedProps: "encrypted",
        createdAt: NOW_SECONDS,
      },
    },
  ];
  for (const { key, value } of grants) {
    await store.put(key, JSON.stringify(value));
  }
  for (const key of [
    "token:user-1:grant_old-1:token-a",
    "token:user-1:grant_old-1:token-b",
    "token:user-1:grantNew2:token-c",
    "token:user-2:grantOther:token-d",
  ]) {
    await store.put(key, JSON.stringify({ id: key }), { expirationTtl: 3600 });
  }
  return store;
}

/** CIMD のクライアントの ID（クライアントの情報を置いた URL） */
const CIMD_CLIENT_ID = "https://claude.ai/oauth/mcp-oauth-client-metadata";

/**
 * CIMD のクライアントの grant。`client:{clientId}` は保存されず、名前は同意したときに
 * `metadata.clientName` に残す（`src/features/mcp/presentation/authorize.ts`）
 */
function cimdGrant(id: string, redirectUri: string) {
  return {
    id,
    clientId: CIMD_CLIENT_ID,
    userId: "user-1",
    scope: [],
    metadata: { clientName: "Claude" },
    encryptedProps: "encrypted",
    createdAt: NOW_SECONDS,
    redirectUri,
  };
}

describe("listUserMcpConnections", () => {
  it("ユーザーの期限内の接続を新しい順に、クライアントの名前と合わせて返す", async () => {
    await seed();

    expect(await listUserMcpConnections("user-1", TEST_D1)).toEqual([
      {
        id: "grantNew2",
        clientId: "client-noname",
        clientName: null,
        redirectUri: null,
        createdAt: new Date(NOW.getTime() - 60 * 1000),
        lastUsedAt: null,
      },
      {
        id: "grant_old-1",
        clientId: "client-chatgpt",
        clientName: "ChatGPT",
        redirectUri: "https://chatgpt.com/connector/oauth/callback",
        createdAt: new Date(NOW.getTime() - 3600 * 1000),
        lastUsedAt: null,
      },
    ]);
  });

  it("CIMD のクライアントは、同意したときに grant に残した名前を返す", async () => {
    await seed();
    await new D1KvStore(TEST_D1).put(
      "grant:user-1:grantCimd",
      JSON.stringify(cimdGrant("grantCimd", "https://claude.ai/cb")),
    );

    const [connection] = await listUserMcpConnections("user-1", TEST_D1);
    expect(connection).toMatchObject({
      id: "grantCimd",
      clientId: CIMD_CLIENT_ID,
      clientName: "Claude",
    });
  });

  it("接続ごとに、最後に使った日時を返す", async () => {
    const store = await seed();
    // 同じクライアントの grant が 2 つ残る場合（CIMD のクライアントで認可コードの
    // 渡し先が違う場合など）も、接続ごとに分けて返す
    await store.put(
      "grant:user-1:grantSameClient",
      JSON.stringify({
        id: "grantSameClient",
        clientId: "client-chatgpt",
        userId: "user-1",
        scope: [],
        metadata: {},
        encryptedProps: "encrypted",
        createdAt: NOW_SECONDS - 1800,
      }),
    );
    await db.insert(users).values([
      { id: "user-1", name: "ユーザー1" },
      { id: "user-2", name: "ユーザー2" },
    ]);
    await db.insert(mcpConnectionUsages).values([
      {
        userId: "user-1",
        grantId: "grant_old-1",
        lastUsedAt: new Date(NOW.getTime() - 600 * 1000),
      },
      // ほかのユーザーの日時は使わない
      { userId: "user-2", grantId: "grantNew2", lastUsedAt: NOW },
    ]);

    expect(
      (await listUserMcpConnections("user-1", TEST_D1)).map(
        ({ id, lastUsedAt }) => ({ id, lastUsedAt }),
      ),
    ).toEqual([
      { id: "grantNew2", lastUsedAt: null },
      { id: "grantSameClient", lastUsedAt: null },
      {
        id: "grant_old-1",
        lastUsedAt: new Date(NOW.getTime() - 600 * 1000),
      },
    ]);
  });
});

describe("getUserMcpConnection", () => {
  it("ユーザーの期限内の接続だけを返す", async () => {
    await seed();

    expect(
      await getUserMcpConnection("user-1", "grant_old-1", TEST_D1),
    ).toEqual(
      expect.objectContaining({
        id: "grant_old-1",
        clientId: "client-chatgpt",
      }),
    );
    expect(
      await getUserMcpConnection("user-1", "grantExpired", TEST_D1),
    ).toBeNull();
    expect(
      await getUserMcpConnection("user-1", "grantOther", TEST_D1),
    ).toBeNull();
    expect(await getUserMcpConnection("user-1", "missing", TEST_D1)).toBeNull();
  });
});

describe("getGrantClientId", () => {
  it("ユーザーの grant のクライアントの ID を返し、無い・キーの区切りを含む ID なら null", async () => {
    await seed();

    expect(await getGrantClientId("user-1", "grant_old-1", TEST_D1)).toBe(
      "client-chatgpt",
    );
    expect(await getGrantClientId("user-1", "grantOther", TEST_D1)).toBeNull();
    expect(
      await getGrantClientId("user-1", "grantNew2:token-c", TEST_D1),
    ).toBeNull();
  });
});

describe("revokeUserMcpConnection", () => {
  it("接続の grant とアクセストークンだけを削除する", async () => {
    const store = await seed();

    expect(
      await revokeUserMcpConnection("user-1", "grant_old-1", TEST_D1),
    ).toBe(true);

    expect(await store.get("grant:user-1:grant_old-1")).toBeNull();
    expect(await store.get("token:user-1:grant_old-1:token-a")).toBeNull();
    expect(await store.get("token:user-1:grant_old-1:token-b")).toBeNull();
    // ほかの接続・ほかのユーザーの接続・クライアントの登録は残す
    expect(await store.get("grant:user-1:grantNew2")).not.toBeNull();
    expect(await store.get("token:user-1:grantNew2:token-c")).not.toBeNull();
    expect(await store.get("grant:user-2:grantOther")).not.toBeNull();
    expect(await store.get("client:client-chatgpt")).not.toBeNull();
    expect(
      (await listUserMcpConnections("user-1", TEST_D1)).map(({ id }) => id),
    ).toEqual(["grantNew2"]);
  });

  it("解除した接続の読み取りの範囲だけを削除する", async () => {
    await seed();
    await db.insert(users).values([
      { id: "user-1", name: "ユーザー1" },
      { id: "user-2", name: "ユーザー2" },
    ]);
    await db.insert(mcpPermissions).values([
      { userId: "user-1", clientId: "client-chatgpt", readableCatIds: ["c"] },
      { userId: "user-1", clientId: "client-noname", readableCatIds: ["c"] },
      { userId: "user-2", clientId: "client-chatgpt", readableCatIds: ["c"] },
    ]);

    await revokeUserMcpConnection("user-1", "grant_old-1", TEST_D1);

    expect(
      (await db.select().from(mcpPermissions)).map(({ userId, clientId }) => ({
        userId,
        clientId,
      })),
    ).toEqual([
      { userId: "user-1", clientId: "client-noname" },
      { userId: "user-2", clientId: "client-chatgpt" },
    ]);
  });

  it("同じアプリ（CIMD のクライアント）とほかにも接続していれば、共有している読み取りの範囲は残す", async () => {
    const store = await seed();
    await store.put(
      "grant:user-1:grantCimdA",
      JSON.stringify(cimdGrant("grantCimdA", "https://claude.ai/cb-a")),
    );
    await store.put(
      "grant:user-1:grantCimdB",
      JSON.stringify(cimdGrant("grantCimdB", "https://claude.ai/cb-b")),
    );
    await db.insert(users).values({ id: "user-1", name: "ユーザー1" });
    await db.insert(mcpPermissions).values({
      userId: "user-1",
      clientId: CIMD_CLIENT_ID,
      readableCatIds: ["c"],
    });

    await revokeUserMcpConnection("user-1", "grantCimdA", TEST_D1);
    expect(await db.select().from(mcpPermissions)).toHaveLength(1);

    await revokeUserMcpConnection("user-1", "grantCimdB", TEST_D1);
    expect(await db.select().from(mcpPermissions)).toEqual([]);
  });

  it("解除した接続を最後に使った日時の記録だけを削除する", async () => {
    await seed();
    await db.insert(users).values([
      { id: "user-1", name: "ユーザー1" },
      { id: "user-2", name: "ユーザー2" },
    ]);
    await db.insert(mcpConnectionUsages).values([
      { userId: "user-1", grantId: "grant_old-1", lastUsedAt: NOW },
      { userId: "user-1", grantId: "grantNew2", lastUsedAt: NOW },
      { userId: "user-2", grantId: "grantOther", lastUsedAt: NOW },
    ]);

    await revokeUserMcpConnection("user-1", "grant_old-1", TEST_D1);

    expect(
      (await db.select().from(mcpConnectionUsages)).map(
        ({ userId, grantId }) => ({ userId, grantId }),
      ),
    ).toEqual([
      { userId: "user-1", grantId: "grantNew2" },
      { userId: "user-2", grantId: "grantOther" },
    ]);
  });

  it("解除した後は、解除の前に始まったリクエストの記録と重なっても、使った日時の記録を作り直さない", async () => {
    await seed();
    await db.insert(users).values({ id: "user-1", name: "ユーザー1" });
    await recordMcpConnectionUsage(
      "user-1",
      "grant_old-1",
      TEST_D1,
      new Date(NOW.getTime() - 600 * 1000),
    );

    await revokeUserMcpConnection("user-1", "grant_old-1", TEST_D1);
    // 解除の前にトークンを確かめたリクエストの記録が、解除の後に書き込まれる場合を再現する
    await recordMcpConnectionUsage("user-1", "grant_old-1", TEST_D1, NOW);

    expect(await db.select().from(mcpConnectionUsages)).toEqual([]);
  });

  it("解除した後は、トークンの更新と重なっても grant・トークンが書き戻されない", async () => {
    const store = await seed();
    // 解除の前にトークンの更新が grant を読んでいた場合の書き戻しを再現する
    const grantBeforeRevoke = await store.get("grant:user-1:grant_old-1");

    await revokeUserMcpConnection("user-1", "grant_old-1", TEST_D1);
    await store.put("grant:user-1:grant_old-1", grantBeforeRevoke as string);
    await store.put("token:user-1:grant_old-1:token-new", "{}", {
      expirationTtl: 3600,
    });

    expect(await store.get("grant:user-1:grant_old-1")).toBeNull();
    expect(await store.get("token:user-1:grant_old-1:token-new")).toBeNull();
    expect(
      (await listUserMcpConnections("user-1", TEST_D1)).map(({ id }) => id),
    ).toEqual(["grantNew2"]);
    // ほかの接続のトークンは引き続き書き込める
    await store.put("token:user-1:grantNew2:token-new", "{}");
    expect(await store.get("token:user-1:grantNew2:token-new")).toBe("{}");
  });

  it("別のユーザーの接続は解除できない", async () => {
    const store = await seed();

    expect(await revokeUserMcpConnection("user-1", "grantOther", TEST_D1)).toBe(
      false,
    );

    expect(await store.get("grant:user-2:grantOther")).not.toBeNull();
    expect(await store.get("token:user-2:grantOther:token-d")).not.toBeNull();
  });

  it("存在しない ID や、キーの区切りを含む ID は何も削除しない", async () => {
    const store = await seed();

    expect(await revokeUserMcpConnection("user-1", "missing", TEST_D1)).toBe(
      false,
    );
    expect(
      await revokeUserMcpConnection("user-2:grantOther", "x", TEST_D1),
    ).toBe(false);
    expect(
      await revokeUserMcpConnection("user-1", "grantNew2:token-c", TEST_D1),
    ).toBe(false);

    expect(await store.get("grant:user-1:grantNew2")).not.toBeNull();
    expect(await store.get("token:user-1:grantNew2:token-c")).not.toBeNull();
    expect(await store.get("grant:user-2:grantOther")).not.toBeNull();
  });
});

describe("getMcpClientSummaries", () => {
  async function getMcpClientSummary(
    userId: string,
    clientId: string,
    database: D1Database,
  ) {
    const ref = { userId, clientId };
    const summaries = await getMcpClientSummaries([ref], database);
    return summaries.get(mcpClientSummaryKey(ref));
  }

  it("登録の名前と、grant の認可コードの渡し先のアプリを返す", async () => {
    await seed();

    expect(
      await getMcpClientSummary("user-1", "client-chatgpt", TEST_D1),
    ).toEqual({
      clientName: "ChatGPT",
      app: "openai",
    });
  });

  it("CIMD のクライアントは grant に残した名前と、渡し先のアプリを返す", async () => {
    const store = new D1KvStore(TEST_D1);
    await store.put(
      "grant:user-1:grantCimd",
      JSON.stringify(
        cimdGrant("grantCimd", "https://claude.ai/api/mcp/auth_callback"),
      ),
    );

    expect(
      await getMcpClientSummary("user-1", CIMD_CLIENT_ID, TEST_D1),
    ).toEqual({
      clientName: "Claude",
      app: "claude",
    });
  });

  it("接続を解除した CIMD のクライアントは、ID の URL からアプリを決める", async () => {
    expect(
      await getMcpClientSummary("user-1", CIMD_CLIENT_ID, TEST_D1),
    ).toEqual({
      clientName: null,
      app: "claude",
    });
  });

  it("接続を解除したクライアントは、登録の渡し先がすべて同じアプリのときだけアプリを返す", async () => {
    const store = new D1KvStore(TEST_D1);
    await store.put(
      "client:client-same",
      JSON.stringify({
        clientId: "client-same",
        clientName: "ChatGPT",
        redirectUris: [
          "https://chatgpt.com/connector/oauth/callback",
          "https://chat.openai.com/aip/callback",
        ],
      }),
    );
    await store.put(
      "client:client-mixed",
      JSON.stringify({
        clientId: "client-mixed",
        clientName: "ChatGPT",
        redirectUris: [
          "https://chatgpt.com/connector/oauth/callback",
          "https://example.com/callback",
        ],
      }),
    );

    expect(await getMcpClientSummary("user-1", "client-same", TEST_D1)).toEqual(
      {
        clientName: "ChatGPT",
        app: "openai",
      },
    );
    expect(
      await getMcpClientSummary("user-1", "client-mixed", TEST_D1),
    ).toEqual({
      clientName: "ChatGPT",
      app: null,
    });
  });

  it("grant の渡し先がわからないアプリなら、登録の渡し先は使わない", async () => {
    const store = new D1KvStore(TEST_D1);
    await store.put(
      "client:client-spoofed",
      JSON.stringify({
        clientId: "client-spoofed",
        clientName: "ChatGPT",
        redirectUris: ["https://chatgpt.com/connector/oauth/callback"],
      }),
    );
    await store.put(
      "grant:user-1:grantSpoofed",
      JSON.stringify({
        id: "grantSpoofed",
        clientId: "client-spoofed",
        userId: "user-1",
        scope: [],
        metadata: {},
        encryptedProps: "encrypted",
        createdAt: NOW_SECONDS,
        redirectUri: "https://example.com/callback",
      }),
    );

    expect(
      await getMcpClientSummary("user-1", "client-spoofed", TEST_D1),
    ).toEqual({
      clientName: "ChatGPT",
      app: null,
    });
  });

  it("登録も grant も無いクライアントは、名前もアプリも返さない", async () => {
    expect(await getMcpClientSummary("user-1", "client-gone", TEST_D1)).toEqual(
      {
        clientName: null,
        app: null,
      },
    );
  });

  it("ユーザーごとの grant を取り違えず、期限切れの登録は使わない", async () => {
    const store = new D1KvStore(TEST_D1);
    const chatgpt = {
      clientId: "shared",
      clientName: "共有のアプリ",
      redirectUris: [
        "https://chatgpt.com/connector/oauth/callback",
        "https://claude.ai/api/mcp/auth_callback",
      ],
    };
    await store.put("client:shared", JSON.stringify(chatgpt));
    await store.put(
      "client:expired",
      JSON.stringify({ clientId: "expired", clientName: "期限切れ" }),
      { expiration: NOW_SECONDS - 1 },
    );
    const grant = (userId: string, redirectUri: string) =>
      store.put(
        `grant:${userId}:g`,
        JSON.stringify({
          ...cimdGrant("g", redirectUri),
          userId,
          clientId: "shared",
        }),
      );
    await grant("user-1", chatgpt.redirectUris[0]);
    await grant("user-10", chatgpt.redirectUris[1]);

    const refs = [
      { userId: "user-1", clientId: "shared" },
      { userId: "user-10", clientId: "shared" },
      { userId: "user-1", clientId: "expired" },
    ];
    const summaries = await getMcpClientSummaries(refs, TEST_D1);

    expect(refs.map((ref) => summaries.get(mcpClientSummaryKey(ref)))).toEqual([
      { clientName: "共有のアプリ", app: "openai" },
      { clientName: "共有のアプリ", app: "claude" },
      { clientName: null, app: null },
    ]);
  });
});

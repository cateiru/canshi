// @vitest-environment node
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import {
  cats,
  householdMembers,
  households,
  mcpPermissions,
  poopRecords,
  recordChangeLogs,
  users,
} from "@/db/schema";
import { PERMISSION_RECORD_TYPES } from "@/features/external-access/domain/permissionRules";
import type { McpProps } from "../domain/props";

// `./tools/tools.test.ts` と同様に、`getDb` をテスト用の sql.js に差し替える
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

const { createCanshiMcpHandler } = await import("./agent");
const canshiMcpHandler = createCanshiMcpHandler("/mcp");

const env = { DB: {} as D1Database } as Env;

beforeEach(async () => {
  const SQL = await initSqlJs();
  const raw = drizzle(new SQL.Database());
  await migrate(raw, { migrationsFolder: "./drizzle" });
  db = raw as unknown as ReturnType<typeof getDb>;

  await db.insert(users).values([
    { id: "user-1", name: "ユーザー1" },
    { id: "user-2", name: "ユーザー2" },
  ]);
  await db.insert(households).values([
    { id: "house-1", name: "家1" },
    { id: "house-2", name: "家2" },
  ]);
  await db.insert(householdMembers).values([
    { householdId: "house-1", userId: "user-1", role: "owner" },
    { householdId: "house-2", userId: "user-2", role: "owner" },
  ]);
  await db.insert(cats).values([
    { id: "cat-1", name: "たま", sex: "female", householdId: "house-1" },
    { id: "cat-2", name: "くろ", sex: "male", householdId: "house-2" },
  ]);
  // 接続（user-1 の client-1、user-2 の client-2）ごとに、自分の家・猫・記録の読み取りを許可する
  await db.insert(mcpPermissions).values([
    {
      userId: "user-1",
      clientId: "client-1",
      readableHouseholdIds: ["house-1"],
      readableCatIds: ["cat-1"],
      readableRecordTypes: { "cat-1": [...PERMISSION_RECORD_TYPES] },
    },
    {
      userId: "user-2",
      clientId: "client-2",
      readableHouseholdIds: ["house-2"],
      readableCatIds: ["cat-2"],
      readableRecordTypes: { "cat-2": [...PERMISSION_RECORD_TYPES] },
    },
  ]);
});

afterEach(() => {
  vi.clearAllMocks();
});

/** `/mcp` へのリクエストと、その応答 */
type Exchange = { request: Request; response: Response };

/**
 * `canshiMcpHandler` に直接つなぐ MCP のクライアント。`OAuthProvider` と
 * `withMcpClientId` の代わりに、リクエストごとに `getProps()` の値を `ctx.props` に入れる
 */
async function connect(
  getProps: () => McpProps,
  versionNegotiation: "legacy" | "auto",
) {
  const exchanges: Exchange[] = [];
  const transport = new StreamableHTTPClientTransport(
    new URL("https://canshi.test/mcp"),
    {
      fetch: async (input, init) => {
        const request = new Request(input, init);
        const ctx = {
          props: getProps(),
          waitUntil: () => {},
          passThroughOnException: () => {},
        } as unknown as ExecutionContext;
        const response = await canshiMcpHandler.fetch(
          request.clone() as Parameters<typeof canshiMcpHandler.fetch>[0],
          env,
          ctx,
        );
        exchanges.push({ request, response: response.clone() });
        return response;
      },
    },
  );
  const client = new Client(
    { name: "test-client", version: "1.0.0" },
    { versionNegotiation: { mode: versionNegotiation } },
  );
  await client.connect(transport);
  return { client, exchanges };
}

/** `list_cats` の結果の猫の名前 */
async function listCatNames(client: Client) {
  const result = await client.callTool({ name: "list_cats", arguments: {} });
  const content = result.content as { type: "text"; text: string }[];
  const value = JSON.parse(content[0].text) as { cats: { name: string }[] };
  return value.cats.map(({ name }) => name);
}

/** 応答の JSON-RPC のメッセージ（JSON・SSE のどちらの応答でも読む） */
async function readMessage(response: Response) {
  const text = await response.text();
  const data = response.headers
    .get("content-type")
    ?.includes("text/event-stream")
    ? text
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length).trim())
        .join("")
    : text;
  return JSON.parse(data) as { result?: Record<string, unknown> };
}

async function findExchange(exchanges: Exchange[], method: string) {
  for (const exchange of exchanges) {
    const body = (await exchange.request
      .clone()
      .json()
      .catch(() => null)) as {
      method?: string;
    } | null;
    if (body?.method === method) {
      return exchange;
    }
  }
  throw new Error(`${method} のリクエストがありません`);
}

const user1 = (): McpProps => ({ userId: "user-1", clientId: "client-1" });

describe("canshiMcpHandler", () => {
  it("2026-07-28 版のクライアントには server/discover で版を伝え、セッションを持たずに応答する", async () => {
    const { client, exchanges } = await connect(user1, "auto");

    expect(client.getProtocolEra()).toBe("modern");
    expect(client.getNegotiatedProtocolVersion()).toBe("2026-07-28");
    await findExchange(exchanges, "server/discover");
    await expect(findExchange(exchanges, "initialize")).rejects.toThrow();
    for (const { response } of exchanges) {
      expect(response.headers.get("mcp-session-id")).toBeNull();
    }
  });

  it("2026-07-28 版の tools/list の結果には resultType とキャッシュの指定（キャッシュしない）を付ける", async () => {
    const { client, exchanges } = await connect(user1, "auto");

    const { tools } = await client.listTools();
    expect(tools.map(({ name }) => name)).toContain("list_cats");

    const { response } = await findExchange(exchanges, "tools/list");
    const { result } = await readMessage(response);
    expect(result).toMatchObject({
      resultType: "complete",
      ttlMs: 0,
      cacheScope: "private",
    });
  });

  it("2026-07-28 版のクライアントからツールを呼べ、結果には resultType とサーバーの情報を付ける", async () => {
    const { client, exchanges } = await connect(user1, "auto");

    expect(await listCatNames(client)).toEqual(["たま"]);

    const { response } = await findExchange(exchanges, "tools/call");
    const { result } = await readMessage(response);
    expect(result).toMatchObject({
      resultType: "complete",
      _meta: {
        "io.modelcontextprotocol/serverInfo": { name: "CANSHI MCP Server" },
      },
    });
  });

  it("initialize で始める以前の版のクライアントにも、セッションを持たずに応答する", async () => {
    const { client, exchanges } = await connect(user1, "legacy");

    expect(client.getProtocolEra()).toBe("legacy");
    expect(await listCatNames(client)).toEqual(["たま"]);
    for (const { response } of exchanges) {
      expect(response.headers.get("mcp-session-id")).toBeNull();
    }
  });

  it("ユーザー・接続はリクエストごとの props から求める", async () => {
    let props = user1();
    const { client } = await connect(() => props, "auto");
    expect(await listCatNames(client)).toEqual(["たま"]);

    props = { userId: "user-2", clientId: "client-2" };
    expect(await listCatNames(client)).toEqual(["くろ"]);

    props = { userId: "user-2" };
    const result = await client.callTool({ name: "list_cats", arguments: {} });
    expect(result.isError).toBe(true);
  });

  it("範囲を保存していない接続からは、家・猫・記録のどれも読み取れない", async () => {
    const { client } = await connect(
      () => ({ userId: "user-1", clientId: "client-unknown" }),
      "auto",
    );

    expect(await listCatNames(client)).toEqual([]);
    const result = await client.callTool({
      name: "list_timeline",
      arguments: { catId: "cat-1", year: 2026, month: 10 },
    });
    expect(result.isError).toBe(true);
    expect(result.content).toEqual([
      { type: "text", text: 'catId="cat-1" の猫が見つかりません' },
    ]);
  });

  it("ツールの想定外の例外はログに残し、応答はツールのエラーのままにする", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { client } = await connect(user1, "auto");
    const error = new TypeError("D1 の障害");
    db = {
      select() {
        throw error;
      },
    } as unknown as ReturnType<typeof getDb>;

    const result = await client.callTool({ name: "list_cats", arguments: {} });

    expect(result.isError).toBe(true);
    const message = "MCP のツールの処理に失敗しました（list_cats）";
    expect(consoleError.mock.calls).toEqual([
      [{ event: "app.error", message, errorName: "TypeError" }],
      [message, error],
    ]);
    consoleError.mockRestore();
  });
});

describe("list_timeline", () => {
  it("記録には作成・編集した人と日時を古い順に添え、記念日には添えない", async () => {
    await db
      .update(cats)
      .set({ birthDate: "2025-10-05", birthDatePrecision: "day" })
      .where(eq(cats.id, "cat-1"));
    await db.insert(poopRecords).values([
      {
        id: "poop-1",
        catId: "cat-1",
        occurredAt: new Date("2026-10-10T00:00:00.000Z"),
        consistency: "normal",
      },
      {
        id: "poop-2",
        catId: "cat-1",
        occurredAt: new Date("2026-10-11T00:00:00.000Z"),
        consistency: "normal",
      },
    ]);
    await db.insert(recordChangeLogs).values([
      {
        recordType: "poop_record",
        recordId: "poop-1",
        action: "create",
        userId: "user-1",
        mcpClientId: "client-1",
        createdAt: new Date("2026-10-10T00:01:00.000Z"),
      },
      {
        recordType: "poop_record",
        recordId: "poop-1",
        action: "update",
        userId: "user-1",
        createdAt: new Date("2026-10-10T00:02:00.000Z"),
      },
    ]);

    const { client } = await connect(user1, "auto");
    const result = await client.callTool({
      name: "list_timeline",
      arguments: { catId: "cat-1", year: 2026, month: 10 },
    });
    const content = result.content as { type: "text"; text: string }[];
    const value = JSON.parse(content[0].text) as {
      entries: { id: string; type: string; changeHistory?: unknown[] }[];
    };

    expect(
      value.entries.map(({ id, type, changeHistory }) => ({
        id,
        type,
        changeHistory,
      })),
    ).toEqual([
      { id: "poop-2", type: "poop", changeHistory: [] },
      {
        id: "poop-1",
        type: "poop",
        changeHistory: [
          {
            action: "create",
            changedAt: "2026-10-10T00:01:00.000Z",
            // 接続のクライアントを登録していないため、アプリの名前はわからない
            changedBy: { kind: "ai", userName: "ユーザー1", clientName: null },
          },
          {
            action: "update",
            changedAt: "2026-10-10T00:02:00.000Z",
            changedBy: { kind: "user", userName: "ユーザー1" },
          },
        ],
      },
      // 誕生日（生まれた日からの毎月の記念日）は記録ではないため、履歴を添えない
      { id: expect.any(String), type: "birthday", changeHistory: undefined },
    ]);
  });
});

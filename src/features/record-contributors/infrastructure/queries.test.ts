// @vitest-environment node

import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import {
  apiTokens,
  householdMembers,
  households,
  type NewRecordChangeLog,
  recordChangeLogs,
  users,
} from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import {
  formatRecordContributorLabel,
  type RecordContributions,
} from "@/domain/record-contributors/contributor";
import { D1KvStore } from "@/features/mcp/infrastructure/d1KvStore";
import { listRecordContributors, recordContributorKey } from "./queries";

let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

beforeEach(async () => {
  const SQL = await initSqlJs();
  db = drizzle(new SQL.Database()) as unknown as ReturnType<typeof getDb>;
  await migrate(db as unknown as ReturnType<typeof drizzle>, {
    migrationsFolder: "./drizzle",
  });
  // アイコン画像の列は media_assets への外部キーだが、sql.js では制約を有効にしていないため
  // 画像の行は作らない
  await db.insert(users).values([
    { id: "viewer", name: "見る人", iconMediaAssetId: "icon-asset" },
    { id: "member", name: "家族", iconMediaAssetId: "icon-asset" },
    { id: "former", name: "元の家族", iconMediaAssetId: "icon-asset" },
  ]);
  await db.insert(households).values([
    { id: "household-1", name: "家" },
    { id: "household-2", name: "別の家" },
  ]);
  await db.insert(householdMembers).values([
    { householdId: "household-1", userId: "viewer", role: "owner" },
    { householdId: "household-1", userId: "member", role: "member" },
    { householdId: "household-2", userId: "former", role: "owner" },
  ]);
});

async function insertLogs(
  logs: Omit<NewRecordChangeLog, "recordType">[],
  recordType: NewRecordChangeLog["recordType"] = "poop_record",
) {
  await db
    .insert(recordChangeLogs)
    .values(logs.map((log) => ({ recordType, ...log })));
}

describe("listRecordContributors", () => {
  it("作成・編集した人を最初に操作した順に、人ごとに 1 件にまとめ、保存ごとの履歴とあわせて返す", async () => {
    await insertLogs([
      {
        recordId: "record-1",
        action: "create",
        userId: "member",
        createdAt: new Date("2026-07-01T00:00:00Z"),
      },
      {
        recordId: "record-1",
        action: "update",
        userId: "viewer",
        createdAt: new Date("2026-07-02T00:00:00Z"),
      },
      {
        recordId: "record-1",
        action: "update",
        userId: "member",
        createdAt: new Date("2026-07-03T00:00:00Z"),
      },
    ]);

    const result = await listRecordContributors(
      [
        { recordType: "poop_record", recordId: "record-1" },
        { recordType: "poop_record", recordId: "record-without-logs" },
      ],
      "viewer",
      TEST_D1,
    );

    expect(result).toEqual(
      new Map([
        [
          recordContributorKey("poop_record", "record-1"),
          {
            contributors: [
              {
                kind: "user",
                userName: "家族",
                iconMediaAssetId: "icon-asset",
              },
              {
                kind: "user",
                userName: "見る人",
                iconMediaAssetId: "icon-asset",
              },
            ],
            history: [
              {
                action: "create",
                contributorIndex: 0,
                changedAt: new Date("2026-07-01T00:00:00Z"),
              },
              {
                action: "update",
                contributorIndex: 1,
                changedAt: new Date("2026-07-02T00:00:00Z"),
              },
              {
                action: "update",
                contributorIndex: 0,
                changedAt: new Date("2026-07-03T00:00:00Z"),
              },
            ],
          },
        ],
      ]),
    );
  });

  it("API からの操作は、画面からの操作とも別に、トークンごとに返す", async () => {
    await db.insert(apiTokens).values({
      id: "token-1",
      userId: "member",
      name: "体重計",
      tokenHash: "hash-1",
    });
    await insertLogs([
      {
        recordId: "record-1",
        action: "create",
        userId: "member",
        apiTokenId: "token-1",
        createdAt: new Date("2026-07-01T00:00:00Z"),
      },
      {
        recordId: "record-1",
        action: "update",
        userId: "member",
        createdAt: new Date("2026-07-02T00:00:00Z"),
      },
      {
        recordId: "record-1",
        action: "update",
        userId: "member",
        apiTokenId: "deleted-token",
        createdAt: new Date("2026-07-03T00:00:00Z"),
      },
    ]);

    const result = await listRecordContributors(
      [{ recordType: "poop_record", recordId: "record-1" }],
      "viewer",
      TEST_D1,
    );

    const { contributors } = result.get(
      recordContributorKey("poop_record", "record-1"),
    ) as RecordContributions;
    expect(contributors).toEqual([
      { kind: "api", userName: "家族", tokenName: "体重計" },
      { kind: "user", userName: "家族", iconMediaAssetId: "icon-asset" },
      { kind: "api", userName: "家族", tokenName: null },
    ]);
    expect(contributors.map(formatRecordContributorLabel)).toEqual([
      "体重計（家族のAPIトークン）",
      "家族",
      "削除されたトークン（家族のAPIトークン）",
    ]);
  });

  it("同じ秒の操作は追加した順にする", async () => {
    const at = new Date("2026-07-01T00:00:00Z");
    await insertLogs([
      {
        recordId: "record-1",
        action: "create",
        userId: "viewer",
        createdAt: at,
      },
      {
        recordId: "record-1",
        action: "update",
        userId: "member",
        createdAt: at,
      },
    ]);

    const result = await listRecordContributors(
      [{ recordType: "poop_record", recordId: "record-1" }],
      "viewer",
      TEST_D1,
    );

    expect(
      result
        .get(recordContributorKey("poop_record", "record-1"))
        ?.contributors.map((contributor) => contributor.userName),
    ).toEqual(["見る人", "家族"]);
  });

  it("記録の種類が違う同じ ID の履歴・削除の履歴は含めない", async () => {
    await insertLogs([
      { recordId: "record-1", action: "create", userId: "viewer" },
      { recordId: "record-1", action: "delete", userId: "member" },
    ]);
    await insertLogs(
      [{ recordId: "record-1", action: "create", userId: "member" }],
      "vomit_record",
    );

    const result = await listRecordContributors(
      [{ recordType: "poop_record", recordId: "record-1" }],
      "viewer",
      TEST_D1,
    );

    const contributions = result.get(
      recordContributorKey("poop_record", "record-1"),
    );
    expect(contributions?.contributors).toEqual([
      { kind: "user", userName: "見る人", iconMediaAssetId: "icon-asset" },
    ]);
    expect(contributions?.history).toHaveLength(1);
  });

  it("同じ家にいないユーザーのアイコン画像は返さない", async () => {
    await insertLogs([
      { recordId: "record-1", action: "create", userId: "former" },
    ]);

    const result = await listRecordContributors(
      [{ recordType: "poop_record", recordId: "record-1" }],
      "viewer",
      TEST_D1,
    );

    expect(
      result.get(recordContributorKey("poop_record", "record-1"))?.contributors,
    ).toEqual([{ kind: "user", userName: "元の家族", iconMediaAssetId: null }]);
  });

  it("AI との接続からの操作は、接続ごとにアプリとして返し、画面からの操作とは分ける", async () => {
    const store = new D1KvStore(TEST_D1);
    await store.put(
      "client:client-chatgpt",
      JSON.stringify({
        clientId: "client-chatgpt",
        clientName: "ChatGPT",
        redirectUris: ["https://chatgpt.com/connector/oauth/callback"],
      }),
    );
    await insertLogs([
      { recordId: "record-1", action: "create", userId: "member" },
      {
        recordId: "record-1",
        action: "update",
        userId: "member",
        mcpClientId: "client-chatgpt",
      },
      {
        recordId: "record-1",
        action: "update",
        userId: "member",
        mcpClientId: "client-unknown",
      },
    ]);

    const result = await listRecordContributors(
      [{ recordType: "poop_record", recordId: "record-1" }],
      "viewer",
      TEST_D1,
    );

    expect(
      result.get(recordContributorKey("poop_record", "record-1"))?.contributors,
    ).toEqual([
      { kind: "user", userName: "家族", iconMediaAssetId: "icon-asset" },
      {
        kind: "ai",
        userName: "家族",
        clientName: "ChatGPT",
        app: "openai",
      },
      { kind: "ai", userName: "家族", clientName: null, app: null },
    ]);
  });

  it("記録を指定しなければ問い合わせずに空を返す", async () => {
    expect(await listRecordContributors([], "viewer", TEST_D1)).toEqual(
      new Map(),
    );
  });
});

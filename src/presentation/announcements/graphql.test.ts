// @vitest-environment node
import { expect, it, vi } from "vitest";
import { announcements } from "@/db/schema";
import { createTestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

it("運営からのお知らせの本文を読める。なければ「見つからない」にする", async () => {
  const { db } = await createTestDb();
  const { user } = await insertHouseholds(db);
  await db.insert(announcements).values({
    id: "announcement-1",
    title: "メンテナンスのお知らせ",
    body: "1 行目\nhttps://example.com",
    sendsPush: true,
    sendsEmail: false,
    createdAt: new Date("2026-12-24T03:00:00Z"),
  });
  const read = (id: string) =>
    executeGraphql(
      user,
      "query ($id: ID!) { announcement(id: $id) { id title body sentAt } }",
      { id },
    );

  expect((await read("announcement-1")).data.announcement).toEqual({
    id: "announcement-1",
    title: "メンテナンスのお知らせ",
    body: "1 行目\nhttps://example.com",
    sentAt: "2026-12-24T03:00:00.000Z",
  });
  expect(errorCodeOf(await read("none"))).toBe("NOT_FOUND");
});

// @vitest-environment node
import { asc } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { feedingSchedules, notifications, type User } from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let user: User;

beforeEach(async () => {
  ({ db } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  await db.insert(feedingSchedules).values([
    { id: "evening", householdId: "house-1", time: "18:00" },
    { id: "morning", householdId: "house-1", time: "07:00" },
    { id: "other", householdId: "house-2", time: "07:00" },
  ]);
  await db.insert(notifications).values(
    (["feeding_time", "feeding_not_recorded"] as const).map((kind) => ({
      id: kind,
      kind,
      householdId: "house-1",
      referenceId: "morning",
      dedupeKey: kind,
      title: "ごはんの時間です",
      body: "",
      url: "/",
      dueAt: new Date("2026-11-02T07:00:00Z"),
    })),
  );
});

const FIELDS = "id household { id } time notifyAtTime remindIfNotRecorded";
const LIST = `{ households { feedingSchedules { ${FIELDS} } } }`;
const CREATE = `mutation ($input: CreateFeedingScheduleInput!) {
  createFeedingSchedule(input: $input) { feedingSchedule { ${FIELDS} } }
}`;
const UPDATE = `mutation ($id: ID!, $input: UpdateFeedingScheduleInput!) {
  updateFeedingSchedule(id: $id, input: $input) { feedingSchedule { ${FIELDS} } }
}`;
const DELETE = "mutation ($id: ID!) { deleteFeedingSchedule(id: $id) }";

const execute = (query: string, variables?: Record<string, unknown>) =>
  executeGraphql(user, query, variables);

const statuses = async () =>
  Object.fromEntries(
    (await db.select().from(notifications)).map(({ id, status }) => [
      id,
      status,
    ]),
  );

const schedules = () =>
  db.select().from(feedingSchedules).orderBy(asc(feedingSchedules.id));

describe("ごはんの時間", () => {
  it("家のごはんの時間を時刻順に読む", async () => {
    const result = await execute(LIST);
    expect(result.data.households).toEqual([
      {
        feedingSchedules: ["morning", "evening"].map((id) => ({
          id,
          household: { id: "house-1" },
          time: id === "morning" ? "07:00" : "18:00",
          notifyAtTime: true,
          remindIfNotRecorded: true,
        })),
      },
    ]);
  });

  it("追加する。お知らせは、省略すると画面と同じく両方オンになる", async () => {
    const result = await execute(CREATE, {
      input: {
        householdId: "house-1",
        time: "12:15",
        remindIfNotRecorded: false,
      },
    });
    expect(result.data.createFeedingSchedule.feedingSchedule).toEqual({
      id: expect.any(String),
      household: { id: "house-1" },
      time: "12:15",
      notifyAtTime: true,
      remindIfNotRecorded: false,
    });
  });

  it("お知らせの設定を変えると、オフにした種類の未対応のお知らせを無視にする", async () => {
    const result = await execute(UPDATE, {
      id: "morning",
      input: { remindIfNotRecorded: false },
    });
    expect(result.data.updateFeedingSchedule.feedingSchedule).toMatchObject({
      time: "07:00",
      notifyAtTime: true,
      remindIfNotRecorded: false,
    });
    expect(await statuses()).toEqual({
      feeding_time: "pending",
      feeding_not_recorded: "dismissed",
    });
  });

  it("削除すると、未対応のお知らせも無視にする", async () => {
    expect((await execute(DELETE, { id: "morning" })).data).toEqual({
      deleteFeedingSchedule: "morning",
    });
    expect((await schedules()).map(({ id }) => id)).toEqual([
      "evening",
      "other",
    ]);
    expect(await statuses()).toEqual({
      feeding_time: "dismissed",
      feeding_not_recorded: "dismissed",
    });
  });

  it("入力のエラーは、画面と同じ文言を返す", async () => {
    const errorsOf = async (time: string) =>
      (await execute(CREATE, { input: { householdId: "house-1", time } }))
        .errors?.[0].extensions;

    expect(await errorsOf("07:10")).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: { time: ["時刻は15分刻みの時刻を選択してください"] },
    });
    expect(await errorsOf("07:00")).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: { time: ["07:00はすでに追加されています"] },
    });
  });

  it("所属していない家のものは、存在しないものと同じ応答にし、何も変えない", async () => {
    const before = await schedules();
    const attempts = (id: string, householdId: string) =>
      Promise.all([
        execute(CREATE, { input: { householdId, time: "12:00" } }),
        execute(UPDATE, { id, input: { notifyAtTime: false } }),
        execute(DELETE, { id }),
      ]);

    const missing = await attempts("missing", "missing");
    expect(missing.map(errorCodeOf)).toEqual(Array(3).fill("NOT_FOUND"));
    expect(await attempts("other", "house-2")).toEqual(missing);
    expect(await schedules()).toEqual(before);
  });
});

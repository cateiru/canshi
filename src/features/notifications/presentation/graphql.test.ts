// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cats,
  cleaningRecords,
  cleaningTargets,
  type NewNotification,
  notifications,
  symptoms,
  type User,
} from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));
// テストの DB はすぐに応答するため、猫を確かめる間に D1 との往復の時間がかかることを再現する
vi.mock(
  import("@/features/cats/presentation/graphqlAccess"),
  async (importOriginal) => {
    const original = await importOriginal();
    return {
      ...original,
      requireCat: async (...args) => {
        await new Promise((resolve) => setImmediate(resolve));
        return original.requireCat(...args);
      },
    };
  },
);

let db: TestDb;
let queries: string[];
let user: User;

beforeEach(async () => {
  // 日本時間の 2026-12-24 19:00
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2026-12-24T10:00:30Z"),
  });
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
});
afterEach(() => {
  vi.useRealTimers();
});

const execute = (query: string, variables: Record<string, unknown> = {}) =>
  executeGraphql(user, query, variables);

const CAT = { catId: "cat-1" };

async function insert(id: string, values: Partial<NewNotification> = {}) {
  const target = values.householdId || values.userId || values.catId ? {} : CAT;
  await db.insert(notifications).values({
    id,
    kind: "weight_measurement",
    dedupeKey: id,
    title: `${id} の見出し`,
    body: `${id} の本文`,
    url: "/cats/cat-1",
    dueAt: new Date("2026-12-20T00:00:00Z"),
    ...target,
    ...values,
  });
}

const LISTS = `query ($catId: ID) { viewer {
  unreadNotificationCount
  pendingNotifications(catId: $catId) { totalCount edges { node { id status } } }
  resolvedNotifications(catId: $catId) { totalCount edges { node { id status } } }
} }`;

async function readLists(variables: Record<string, unknown> = {}) {
  const { data, errors } = await execute(LISTS, variables);
  expect(errors).toBe(undefined);
  type List = {
    totalCount: number;
    edges: { node: { id: string; status: string } }[];
  };
  const toIds = ({ edges, totalCount }: List) => {
    expect(totalCount).toBe(edges.length);
    return edges.map(({ node }) => `${node.id}:${node.status}`);
  };
  return {
    unread: data.viewer.unreadNotificationCount,
    pending: toIds(data.viewer.pendingNotifications),
    resolved: toIds(data.viewer.resolvedNotifications),
  };
}

describe("通知の一覧", () => {
  it("参照できる通知を、未対応と対応済みに分けて返す", async () => {
    const past = new Date("2026-12-24T09:00:00Z");
    const future = new Date("2026-12-25T09:00:00Z");
    await insert("cat", { dueAt: new Date("2026-12-22T00:00:00Z") });
    await insert("household", {
      householdId: "house-1",
      kind: "feeding_time",
      dueAt: new Date("2026-12-23T00:00:00Z"),
    });
    await insert("mine", {
      userId: "user-1",
      kind: "announcement",
      readAt: past,
      dueAt: new Date("2026-12-21T00:00:00Z"),
    });
    await insert("snoozed", { status: "snoozed", snoozedUntil: future });
    await insert("woke", { status: "snoozed", snoozedUntil: past });
    await insert("done", { status: "done", updatedAt: past });
    await insert("dismissed", { status: "dismissed", updatedAt: future });
    await insert("other-cat", { catId: "other" });
    await insert("other-household", {
      householdId: "house-2",
      status: "done",
    });
    await insert("other-user", { userId: "user-2" });

    expect(await readLists()).toEqual({
      // 既読の mine と、延期中の snoozed は数えない
      unread: 3,
      pending: [
        "household:PENDING",
        "cat:PENDING",
        "mine:PENDING",
        "woke:PENDING",
      ],
      resolved: ["dismissed:DISMISSED", "done:DONE"],
    });
    expect(await readLists({ catId: "cat-1" })).toMatchObject({
      pending: ["cat:PENDING", "woke:PENDING"],
      resolved: ["dismissed:DISMISSED", "done:DONE"],
    });
  });

  it("画面と同じ中身を返す", async () => {
    await insert("n", {
      kind: "cleaning_due",
      referenceId: "target-1",
      dueAt: new Date("2026-12-22T00:00:00Z"),
      createdAt: new Date("2026-12-22T09:00:00Z"),
      updatedAt: new Date("2026-12-22T09:00:00Z"),
    });
    const { data } = await execute(`{ viewer { pendingNotifications {
      edges { node {
        id kind catId householdId referenceId title body url dueDate status
        snoozedUntil isRead createdAt updatedAt
      } }
    } } }`);
    expect(data.viewer.pendingNotifications.edges[0].node).toEqual({
      id: "n",
      kind: "CLEANING_DUE",
      catId: "cat-1",
      householdId: null,
      referenceId: "target-1",
      title: "n の見出し",
      body: "n の本文",
      url: "/cats/cat-1",
      dueDate: "2026-12-22",
      status: "PENDING",
      snoozedUntil: null,
      isRead: false,
      createdAt: "2026-12-22T09:00:00.000Z",
      updatedAt: "2026-12-22T09:00:00.000Z",
    });
  });

  it("読むときに、最新の通知を 1 回だけ作る", async () => {
    await db
      .update(cats)
      .set({ birthDate: "2025-12-24" })
      .where(eq(cats.id, "cat-1"));

    const { data } = await execute(`{ viewer {
      unreadNotificationCount
      a: pendingNotifications { edges { node { kind catId } } }
      b: pendingNotifications(catId: "cat-1") { totalCount }
    } }`);

    expect(data.viewer.a.edges[0].node).toEqual({
      kind: "BIRTHDAY_YEARLY",
      catId: "cat-1",
    });
    expect(data.viewer.b.totalCount).toBe(data.viewer.a.edges.length);
    // 件数も、作った後のものになる
    expect(data.viewer.unreadNotificationCount).toBe(
      data.viewer.a.edges.length,
    );
    expect(
      queries.filter((query) => query.includes(`from "feeding_schedules"`)),
    ).toHaveLength(1);
  });

  it("カーソルで前後のページを読める", async () => {
    // 同じ日の通知は、ID の順に並ぶ
    for (const [index, id] of ["a", "b", "c", "d", "e"].entries()) {
      await insert(id, {
        dueAt: new Date(Date.UTC(2026, 11, 20 + Math.floor(index / 2))),
        status: "done",
        updatedAt: new Date(Date.UTC(2026, 11, 20, Math.floor(index / 2))),
      });
    }
    for (const field of ["pendingNotifications", "resolvedNotifications"]) {
      await db
        .update(notifications)
        .set({ status: field === "pendingNotifications" ? "pending" : "done" });
      const read = async (args: string) => {
        const { data, errors } = await execute(
          `{ viewer { ${field}(${args}) { totalCount
            pageInfo { hasNextPage hasPreviousPage startCursor endCursor }
            edges { node { id } } } } }`,
        );
        expect(errors).toBe(undefined);
        const { edges, pageInfo, totalCount } = data.viewer[field];
        expect(totalCount).toBe(5);
        return {
          ids: edges.map(({ node }: { node: { id: string } }) => node.id),
          pageInfo,
        };
      };

      const first = await read("first: 2");
      expect(first).toMatchObject({
        ids: ["e", "d"],
        pageInfo: { hasNextPage: true, hasPreviousPage: false },
      });
      const second = await read(
        `first: 2, after: "${first.pageInfo.endCursor}"`,
      );
      expect(second).toMatchObject({
        ids: ["c", "b"],
        pageInfo: { hasNextPage: true, hasPreviousPage: true },
      });
      expect(
        await read(`first: 2, after: "${second.pageInfo.endCursor}"`),
      ).toMatchObject({
        ids: ["a"],
        pageInfo: { hasNextPage: false, hasPreviousPage: true },
      });
      expect(
        await read(`last: 2, before: "${second.pageInfo.startCursor}"`),
      ).toMatchObject({
        ids: ["e", "d"],
        pageInfo: { hasNextPage: true, hasPreviousPage: false },
      });
    }
  });

  it("参照できない猫では絞り込めない。存在しない猫と同じ応答にする", async () => {
    const [other, none] = await Promise.all(
      ["other", "none"].map((catId) => execute(LISTS, { catId })),
    );
    expect(errorCodeOf(other)).toBe("NOT_FOUND");
    expect(other.errors?.[0].message).toBe(none.errors?.[0].message);
  });
});

describe("通知の操作", () => {
  const NOTIFICATION = "notification { id status isRead snoozedUntil }";
  const act = (name: string, id = "n") =>
    execute(`mutation ($id: ID!) { ${name}(id: $id) { ${NOTIFICATION} } }`, {
      id,
    });

  it("完了にする・無視する", async () => {
    await insert("n");
    for (const [name, status] of [
      ["markNotificationDone", "DONE"],
      ["dismissNotification", "DISMISSED"],
    ]) {
      const { data } = await act(name);
      expect(data[name].notification).toMatchObject({ id: "n", status });
    }
    expect(await readLists()).toMatchObject({
      pending: [],
      resolved: ["n:DISMISSED"],
    });
  });

  it("延期すると未読に戻り、その日時になると未対応に戻る", async () => {
    await insert("n", { readAt: new Date() });
    const snooze = (days: number) =>
      execute(
        `mutation ($days: Int!) { snoozeNotification(id: "n", days: $days) { ${NOTIFICATION} } }`,
        { days },
      );

    expect((await snooze(3)).data.snoozeNotification.notification).toEqual({
      id: "n",
      status: "SNOOZED",
      isRead: false,
      snoozedUntil: "2026-12-27T10:00:30.000Z",
    });
    expect((await readLists()).pending).toEqual([]);
    vi.setSystemTime(new Date("2026-12-27T10:00:30Z"));
    expect((await readLists()).pending).toContain("n:PENDING");

    for (const days of [0, 366]) {
      const result = await snooze(days);
      expect(errorCodeOf(result)).toBe("BAD_USER_INPUT");
      expect(result.errors?.[0].extensions.fieldErrors).toEqual({
        days: ["延期する日数は 1 から 365 で指定してください"],
      });
    }
  });

  it("掃除の通知を完了にすると、掃除の記録も 1 件だけ追加する", async () => {
    await db.insert(cleaningTargets).values({
      id: "target-1",
      ...CAT,
      name: "猫砂",
      frequencyValue: 7,
      frequencyUnit: "days",
    });
    await insert("n", { kind: "cleaning_due", referenceId: "target-1" });

    for (let count = 0; count < 2; count++) {
      const { data } = await act("markCleaningNotificationDone");
      expect(data.markCleaningNotificationDone.notification.status).toBe(
        "DONE",
      );
    }
    expect(await db.select().from(cleaningRecords)).toMatchObject([
      // 記録の日時は、日本時間の時計の数字
      {
        cleaningTargetId: "target-1",
        performedAt: new Date("2026-12-24T19:00:30Z"),
      },
    ]);

    await db.update(cleaningTargets).set({ isActive: false });
    await db.update(notifications).set({ status: "pending" });
    const inactive = await act("markCleaningNotificationDone");
    expect(errorCodeOf(inactive)).toBe("CONFLICT");
    expect(inactive.errors?.[0].message).toBe(
      "掃除対象が無効になっているため記録できません。「無視する」で通知を閉じてください",
    );
  });

  it("症状の確認の通知に「解消した」と答えると、症状も解消にする", async () => {
    await db.insert(symptoms).values({
      id: "symptom-1",
      ...CAT,
      onsetAt: new Date("2026-11-20T00:00:00Z"),
      symptomType: "せき",
      status: "ongoing",
    });
    await insert("n", { kind: "symptom_ongoing", referenceId: "symptom-1" });

    const { data } = await act("resolveSymptomNotification");
    expect(data.resolveSymptomNotification.notification.status).toBe("DONE");
    expect(await db.select().from(symptoms)).toMatchObject([
      { status: "resolved" },
    ]);

    await insert("gone", { kind: "symptom_ongoing", referenceId: "none" });
    const gone = await act("resolveSymptomNotification", "gone");
    expect(errorCodeOf(gone)).toBe("CONFLICT");
    expect(gone.errors?.[0].message).toBe(
      "症状の記録が見つかりませんでした。「無視する」で通知を閉じてください",
    );
  });

  it("種類の合わない通知では、記録を変えない", async () => {
    await insert("n");
    for (const name of [
      "markCleaningNotificationDone",
      "resolveSymptomNotification",
    ]) {
      expect(errorCodeOf(await act(name))).toBe("NOT_FOUND");
    }
    expect((await readLists()).pending).toEqual(["n:PENDING"]);
  });

  it("まとめて既読にする。参照できない通知は変えない", async () => {
    await insert("a");
    await insert("b");
    await insert("other", { userId: "user-2" });

    const { data } = await execute(
      `mutation { markNotificationsRead(ids: ["b", "other", "none", "a", "b"]) {
        notifications { id isRead }
      } }`,
    );

    expect(data.markNotificationsRead.notifications).toEqual([
      { id: "b", isRead: true },
      { id: "a", isRead: true },
    ]);
    expect((await readLists()).unread).toBe(0);
    const [other] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, "other"));
    expect(other.readAt).toBe(null);
  });

  it("参照できない通知は、存在しない通知と同じ応答にし、変えない", async () => {
    await insert("other", { catId: "other", kind: "cleaning_due" });
    const actions = [
      ...[
        "markNotificationDone",
        "dismissNotification",
        "markCleaningNotificationDone",
        "resolveSymptomNotification",
      ].map((name) => (id: string) => act(name, id)),
      (id: string) =>
        execute(
          `mutation ($id: ID!) { snoozeNotification(id: $id, days: 1) { ${NOTIFICATION} } }`,
          { id },
        ),
    ];
    for (const run of actions) {
      const other = await run("other");
      expect(errorCodeOf(other)).toBe("NOT_FOUND");
      expect(other.errors?.[0].message).toBe(
        (await run("none")).errors?.[0].message,
      );
    }
    expect(await db.select().from(notifications)).toMatchObject([
      { status: "pending", readAt: null },
    ]);
  });
});

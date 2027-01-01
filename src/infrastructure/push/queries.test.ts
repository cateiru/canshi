// @vitest-environment node

import { isNotNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import {
  announcements,
  cats,
  householdMembers,
  households,
  type NewNotification,
  notifications,
  pushDeliveries,
  pushSubscriptions,
  users,
} from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import {
  listCatAccessesOfSubscribers,
  listHouseholdAccessesOfSubscribers,
  listPushDeliveries,
  listPushSubscriptions,
  listUnpushedNotifications,
  markNotificationsPushed,
} from "./queries";

// `src/infrastructure/notifications/queries.test.ts` と同様に `getDb` をテスト用の sql.js に差し替える
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

beforeAll(async () => {
  const SQL = await initSqlJs();
  db = drizzle(new SQL.Database()) as unknown as ReturnType<typeof getDb>;
  await migrate(db as unknown as ReturnType<typeof drizzle>, {
    migrationsFolder: "./drizzle",
  });

  await db.insert(users).values([
    { id: "owner", name: "オーナー" },
    { id: "neighbor", name: "別の家の人" },
    { id: "quiet", name: "購読していない人" },
  ]);
  await db.insert(households).values([
    { id: "home", name: "わが家" },
    { id: "other", name: "別の家" },
  ]);
  await db.insert(householdMembers).values([
    { householdId: "home", userId: "owner", role: "owner" },
    { householdId: "home", userId: "quiet" },
    { householdId: "other", userId: "neighbor", role: "owner" },
  ]);
  await db.insert(cats).values([
    { id: "tama", name: "たま", sex: "female", householdId: "home" },
    { id: "kuro", name: "クロ", sex: "male", householdId: "other" },
  ]);
  const keys = { p256dh: "p256dh", auth: "auth" };
  await db.insert(pushSubscriptions).values([
    { id: "owner-phone", userId: "owner", endpoint: "https://push/1", ...keys },
    {
      id: "neighbor-phone",
      userId: "neighbor",
      endpoint: "https://push/2",
      ...keys,
    },
    // ユーザーの導入前に登録された購読
    { id: "legacy", endpoint: "https://push/3", ...keys },
  ]);
});

describe("listPushSubscriptions", () => {
  it("ユーザーに紐付いた購読だけを返す", async () => {
    const subscriptions = await listPushSubscriptions(TEST_D1);
    expect(subscriptions.map((subscription) => subscription.id).sort()).toEqual(
      ["neighbor-phone", "owner-phone"],
    );
  });
});

describe("listCatAccessesOfSubscribers", () => {
  it("購読しているユーザーと、その家の猫の組を返す", async () => {
    const accesses = await listCatAccessesOfSubscribers(TEST_D1);
    expect(
      accesses.map(({ userId, catId }) => `${userId}:${catId}`).sort(),
    ).toEqual(["neighbor:kuro", "owner:tama"]);
  });
});

describe("listHouseholdAccessesOfSubscribers", () => {
  it("購読しているユーザーと、その家の組を返す", async () => {
    const accesses = await listHouseholdAccessesOfSubscribers(TEST_D1);
    expect(
      accesses
        .map(({ userId, householdId }) => `${userId}:${householdId}`)
        .sort(),
    ).toEqual(["neighbor:other", "owner:home"]);
  });
});

const NOW = new Date("2026-12-28T00:00:00Z");

function before(minutes: number): Date {
  return new Date(NOW.getTime() - minutes * 60 * 1000);
}

function notification(
  id: string,
  values: Partial<NewNotification> = {},
): NewNotification {
  return {
    id,
    userId: "owner",
    kind: "announcement",
    dedupeKey: id,
    title: id,
    body: "本文",
    url: "/",
    dueAt: NOW,
    createdAt: before(1),
    ...values,
  };
}

describe("listUnpushedNotifications", () => {
  beforeEach(async () => {
    await db.delete(notifications);
    await db.delete(announcements);
  });

  it("Push で送らないと選んだお知らせを除き、お知らせはほかの通知の後に並べる", async () => {
    await db.insert(announcements).values([
      { id: "a-push", title: "", body: "", sendsPush: true, sendsEmail: false },
      { id: "a-mail", title: "", body: "", sendsPush: false, sendsEmail: true },
    ]);
    await db.insert(notifications).values([
      notification("push", { referenceId: "a-push", createdAt: before(30) }),
      notification("mail-only", { referenceId: "a-mail" }),
      notification("inquiry", {
        kind: "inquiry_replied",
        referenceId: "inquiry-1",
      }),
      notification("feeding", {
        userId: null,
        householdId: "home",
        kind: "feeding_time",
        createdAt: before(2),
      }),
      notification("pushed", { referenceId: "a-push", pushedAt: before(1) }),
      notification("done", { referenceId: "a-push", status: "done" }),
    ]);

    const unpushed = await listUnpushedNotifications(NOW, TEST_D1);

    expect(unpushed.map(({ id }) => id)).toEqual([
      "feeding",
      "inquiry",
      "push",
    ]);
  });
});

describe("お知らせを全員に送るときの、上限を超える数の通知", () => {
  const ids = Array.from({ length: 150 }, (_, index) => `many-${index}`);

  beforeEach(async () => {
    await db.delete(notifications);
    for (const id of ids) {
      await db.insert(notifications).values(notification(id));
    }
  });

  it("listPushDeliveries は、分けて読んだ送信の記録をすべて返す", async () => {
    await db.insert(pushDeliveries).values([
      { notificationId: "many-0", subscriptionId: "owner-phone" },
      { notificationId: "many-149", subscriptionId: "owner-phone" },
    ]);

    const deliveries = await listPushDeliveries(ids, TEST_D1);

    expect(deliveries.map(({ notificationId }) => notificationId)).toEqual([
      "many-0",
      "many-149",
    ]);
    await expect(listPushDeliveries([], TEST_D1)).resolves.toEqual([]);
  });

  it("markNotificationsPushed は、指定した通知だけを送信済みにする", async () => {
    await markNotificationsPushed(
      ids.slice(0, 149).map((id) => ({ id, dueAt: NOW })),
      NOW,
      TEST_D1,
    );

    const rows = await db.select().from(notifications);
    expect(
      rows.filter(({ pushedAt }) => pushedAt === null).map(({ id }) => id),
    ).toEqual(["many-149"]);
    expect(rows[0]?.pushedAt).toEqual(NOW);
  });

  it("markNotificationsPushed は、送っている間に次の回へ進んだ通知を送信済みにしない", async () => {
    await markNotificationsPushed(
      [
        { id: "many-0", dueAt: before(60) },
        { id: "many-1", dueAt: NOW },
      ],
      NOW,
      TEST_D1,
    );

    const rows = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(isNotNull(notifications.pushedAt));
    expect(rows).toEqual([{ id: "many-1" }]);
  });
});

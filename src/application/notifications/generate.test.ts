// @vitest-environment node

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  cats,
  feedingRecords,
  feedingSchedules,
  households,
  notifications,
  pushDeliveries,
  pushSubscriptions,
  symptoms,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";

let db: TestDb;
vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const { generateNotifications } = await import("./generate");
const {
  createNotificationGenerationRepository,
  insertHouseholdNotification,
  insertSymptomOngoingNotification,
  resendFeedingReminder,
} = await import(
  "@/infrastructure/notifications/notificationGenerationRepository"
);

/**
 * 症状の確認通知（`symptom_ongoing`）について、`generateNotifications` が DB から集める
 * 「未対応の通知があるか」「最後に対応した日時」が判定に正しく反映されることを、
 * `now` を制御して検証する
 */
describe("generateNotifications（症状の確認通知）", () => {
  beforeAll(async () => {
    ({ db } = await createTestDb());
  });

  async function listSymptomNotifications(symptomId: string) {
    return db
      .select()
      .from(notifications)
      .where(eq(notifications.referenceId, symptomId));
  }

  it("未対応の間は積み重ならず、対応した日から1ヶ月後に再び生成する", async () => {
    // 誕生日などの通知が混ざらないよう、生年月日は未設定にする
    const [cat] = await db
      .insert(cats)
      .values({ name: "たま", sex: "female" })
      .returning();
    const [symptom] = await db
      .insert(symptoms)
      .values({
        catId: cat.id,
        symptomType: "くしゃみ",
        onsetAt: new Date("2026-08-01T09:00:00.000Z"),
        status: "ongoing",
      })
      .returning();

    // JST 2026-09-01 18:00。発症からちょうど1ヶ月
    await generateNotifications(new Date("2026-09-01T09:00:00.000Z"), TEST_D1);
    const first = await listSymptomNotifications(symptom.id);
    expect(first).toHaveLength(1);
    expect(first[0].kind).toBe("symptom_ongoing");
    expect(first[0].title).toBe("たまの「くしゃみ」は解消しましたか？");

    // 対応しないまま2ヶ月目を迎えても、2件目は生成しない
    await generateNotifications(new Date("2026-10-02T09:00:00.000Z"), TEST_D1);
    expect(await listSymptomNotifications(symptom.id)).toHaveLength(1);

    // JST 2026-10-02 に「まだ続いている」と答えた
    await db
      .update(notifications)
      .set({
        status: "done",
        updatedAt: new Date("2026-10-02T10:00:00.000Z"),
      })
      .where(eq(notifications.id, first[0].id));

    // 答えた直後や1ヶ月経つ前は生成しない
    await generateNotifications(new Date("2026-10-02T11:00:00.000Z"), TEST_D1);
    await generateNotifications(new Date("2026-11-01T09:00:00.000Z"), TEST_D1);
    expect(await listSymptomNotifications(symptom.id)).toHaveLength(1);

    // 答えた日から1ヶ月後に再び生成する
    await generateNotifications(new Date("2026-11-02T09:00:00.000Z"), TEST_D1);
    const second = await listSymptomNotifications(symptom.id);
    expect(second).toHaveLength(2);
    expect(second.map((n) => n.status).sort()).toEqual(["done", "pending"]);
  });

  it("解消済みの症状は生成しない", async () => {
    const [cat] = await db
      .insert(cats)
      .values({ name: "みけ", sex: "male" })
      .returning();
    const [symptom] = await db
      .insert(symptoms)
      .values({
        catId: cat.id,
        symptomType: "咳",
        onsetAt: new Date("2026-06-01T09:00:00.000Z"),
        status: "resolved",
      })
      .returning();

    await generateNotifications(new Date("2026-09-01T09:00:00.000Z"), TEST_D1);
    expect(await listSymptomNotifications(symptom.id)).toHaveLength(0);
  });
});

/**
 * 症状を読んでから通知を INSERT するまでの間に、別のリクエストで症状が解消・削除された
 * 場合を、判定済みの候補を直接 INSERT することで再現する
 */
describe("insertSymptomOngoingNotification", () => {
  async function setup(status: "ongoing" | "resolved") {
    const [cat] = await db
      .insert(cats)
      .values({ name: "くろ", sex: "male" })
      .returning();
    const [symptom] = await db
      .insert(symptoms)
      .values({
        catId: cat.id,
        symptomType: "くしゃみ",
        onsetAt: new Date("2026-08-01T09:00:00.000Z"),
        status,
      })
      .returning();
    const candidate = {
      catId: cat.id,
      kind: "symptom_ongoing" as const,
      referenceId: symptom.id,
      dedupeKey: `${cat.id}:symptom_ongoing:${symptom.id}:2026-08-01`,
      dueAt: new Date("2026-09-01T00:00:00.000Z"),
      symptomId: symptom.id,
      symptomType: "くしゃみ",
      status: "ongoing" as const,
      elapsedMonths: 1,
    };
    const message = {
      title: "くろの「くしゃみ」は解消しましたか？",
      body: "「くしゃみ」の症状が「継続中」のまま1ヶ月が経過しました",
      url: `/cats/${cat.id}/symptoms/${symptom.id}/edit`,
    };
    return { cat, symptom, candidate, message };
  }

  async function listByReference(referenceId: string) {
    return db
      .select()
      .from(notifications)
      .where(eq(notifications.referenceId, referenceId));
  }

  it("症状が未解消なら、候補どおりの内容で未対応の通知を作る", async () => {
    const { cat, symptom, candidate, message } = await setup("ongoing");

    await insertSymptomOngoingNotification(db, candidate, message);
    // 同じ dedupe_key では二重に作られない
    await insertSymptomOngoingNotification(db, candidate, message);

    const rows = await listByReference(symptom.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      catId: cat.id,
      kind: "symptom_ongoing",
      dedupeKey: candidate.dedupeKey,
      title: message.title,
      body: message.body,
      url: message.url,
      dueAt: candidate.dueAt,
      status: "pending",
      snoozedUntil: null,
      readAt: null,
      pushedAt: null,
    });
  });

  it("判定後に症状が解消されていれば、通知を作らない", async () => {
    const { symptom, candidate, message } = await setup("resolved");

    await insertSymptomOngoingNotification(db, candidate, message);

    expect(await listByReference(symptom.id)).toHaveLength(0);
  });

  it("判定後に症状が削除されていれば、通知を作らない", async () => {
    const { symptom, candidate, message } = await setup("ongoing");
    await db.delete(symptoms).where(eq(symptoms.id, symptom.id));

    await insertSymptomOngoingNotification(db, candidate, message);

    expect(await listByReference(symptom.id)).toHaveLength(0);
  });

  it("判定後に猫がメモリーへ移されていれば、通知を作らない", async () => {
    const { cat, symptom, candidate, message } = await setup("ongoing");
    await db
      .update(cats)
      .set({ memorialDate: "2026-08-20" })
      .where(eq(cats.id, cat.id));

    await insertSymptomOngoingNotification(db, candidate, message);

    expect(await listByReference(symptom.id)).toHaveLength(0);
  });
});

describe("insertCatNotification", () => {
  async function insertFor(memorialDate: string | null) {
    const [cat] = await db
      .insert(cats)
      .values({ name: "ちび", sex: "male", memorialDate })
      .returning();
    const dedupeKey = `${cat.id}:weight_measurement:2026-09-01`;
    await createNotificationGenerationRepository(TEST_D1).insertCatNotification(
      {
        catId: cat.id,
        kind: "weight_measurement",
        elapsedDays: 30,
        referenceId: null,
        dedupeKey,
        dueAt: new Date("2026-09-01T09:00:00.000Z"),
      },
      { title: "体重を測りましょう", body: "", url: `/cats/${cat.id}` },
    );
    return db
      .select()
      .from(notifications)
      .where(eq(notifications.dedupeKey, dedupeKey));
  }

  it("猫についての未対応の通知を作る", async () => {
    const rows = await insertFor(null);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: "weight_measurement",
      householdId: null,
      userId: null,
      referenceId: null,
      title: "体重を測りましょう",
      status: "pending",
    });
  });

  it("判定後に猫がメモリーへ移されていれば、通知を作らない", async () => {
    expect(await insertFor("2026-08-20")).toEqual([]);
  });
});

/**
 * ごはんの時間の通知（`feeding_time`・`feeding_not_recorded`）について、家のごはんの時間と
 * 家の猫のごはん記録が判定に反映され、猫ごとではなく家に 1 件だけ生成されることを検証する
 */
describe("generateNotifications（ごはんの時間）", () => {
  async function listFeedingNotifications(householdId: string) {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.householdId, householdId));
    return rows.map((row) => row.kind).sort();
  }

  async function setupHousehold(name: string, catNames: string[]) {
    const [household] = await db
      .insert(households)
      .values({ name })
      .returning();
    const householdCats =
      catNames.length === 0
        ? []
        : await db
            .insert(cats)
            .values(
              catNames.map((catName) => ({
                name: catName,
                sex: "female" as const,
                householdId: household.id,
              })),
            )
            .returning();
    await db.insert(feedingSchedules).values([
      { householdId: household.id, time: "07:00" },
      { householdId: household.id, time: "19:00" },
    ]);
    return { household, householdCats };
  }

  it("猫が何匹いても家に 1 件だけ通知し、どの猫の記録もなければリマインダーを出す", async () => {
    const { household } = await setupHousehold("ごはんの家", [
      "しろ",
      "ちゃい",
    ]);

    // JST 2026-09-21 07:00
    await generateNotifications(new Date("2026-09-20T22:00:00.000Z"), TEST_D1);
    expect(await listFeedingNotifications(household.id)).toEqual([
      "feeding_time",
    ]);

    // JST 08:00（07:00 の 1 時間後）
    await generateNotifications(new Date("2026-09-20T23:00:00.000Z"), TEST_D1);
    expect(await listFeedingNotifications(household.id)).toEqual([
      "feeding_not_recorded",
      "feeding_time",
    ]);

    const [reminder] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.kind, "feeding_not_recorded"));
    expect(reminder).toMatchObject({
      catId: null,
      householdId: household.id,
      title: "ごはんあげましたか？",
      body: "07:00のごはんの時間から1時間たちましたが、記録がありません。あげていたら記録しておきましょう",
      url: `/households/${household.id}/feeding-records/new`,
    });

    // 同じ時刻に何度呼んでも重複して生成しない
    await generateNotifications(new Date("2026-09-20T23:00:00.000Z"), TEST_D1);
    expect(await listFeedingNotifications(household.id)).toEqual([
      "feeding_not_recorded",
      "feeding_time",
    ]);
  });

  it("家のどれかの猫に記録があればリマインダーを出さない", async () => {
    const { household, householdCats } = await setupHousehold("1匹の家", [
      "みけ",
    ]);
    const [cat] = householdCats;

    // JST 2026-09-22 07:00
    await generateNotifications(new Date("2026-09-21T22:00:00.000Z"), TEST_D1);
    const [timeNotification] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.householdId, household.id));
    expect(timeNotification).toMatchObject({
      kind: "feeding_time",
      title: "ごはんの時間です",
      url: `/households/${household.id}/feeding-records/new`,
    });

    // JST 07:30 に記録した（naive UTC）
    await db.insert(feedingRecords).values({
      catId: cat.id,
      occurredAt: new Date("2026-09-22T07:30:00.000Z"),
    });

    // JST 08:00
    await generateNotifications(new Date("2026-09-21T23:00:00.000Z"), TEST_D1);
    expect(await listFeedingNotifications(household.id)).toEqual([
      "feeding_time",
    ]);
  });

  /** その家の、記録がないときのリマインダー */
  async function findReminders(householdId: string) {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.householdId, householdId));
    return rows.filter((row) => row.kind === "feeding_not_recorded");
  }

  it("記録がない間は、1 件のリマインダーを 1 時間ごとに書き換え、未読・未送信に戻す", async () => {
    const { household } = await setupHousehold("急かす家", ["そら"]);
    const [subscription] = await db
      .insert(pushSubscriptions)
      .values({
        endpoint: "https://push.example.com/hourly",
        p256dh: "p256dh",
        auth: "auth",
      })
      .returning();
    const listDeliveries = (notificationId: string) =>
      db
        .select()
        .from(pushDeliveries)
        .where(eq(pushDeliveries.notificationId, notificationId));

    // JST 2026-10-01 08:00 に 1 回目を作り、送信して読んだ
    await generateNotifications(new Date("2026-09-30T23:00:00.000Z"), TEST_D1);
    const [first] = await findReminders(household.id);
    const sentAt = new Date("2026-09-30T23:01:00.000Z");
    const markSent = async () => {
      await db
        .insert(pushDeliveries)
        .values({ notificationId: first.id, subscriptionId: subscription.id });
      await db
        .update(notifications)
        .set({ pushedAt: sentAt, readAt: sentAt })
        .where(eq(notifications.id, first.id));
    };
    await markSent();

    // JST 08:15 の実行では、同じ回のため送り直さない
    await generateNotifications(new Date("2026-09-30T23:15:00.000Z"), TEST_D1);
    expect(await findReminders(household.id)).toEqual([
      { ...first, pushedAt: sentAt, readAt: sentAt },
    ]);
    expect(await listDeliveries(first.id)).toHaveLength(1);

    // JST 09:00・10:00
    for (const [now, title, dueAt] of [
      [
        "2026-10-01T00:00:00.000Z",
        "ごはんがまだ記録されていないようです",
        "2026-10-01T09:00:00.000Z",
      ],
      [
        "2026-10-01T01:00:00.000Z",
        "そらがごはんを欲しがっています",
        "2026-10-01T10:00:00.000Z",
      ],
    ]) {
      await generateNotifications(new Date(now), TEST_D1);
      expect(await findReminders(household.id)).toEqual([
        expect.objectContaining({
          id: first.id,
          title,
          dueAt: new Date(dueAt),
          status: "pending",
          readAt: null,
          pushedAt: null,
        }),
      ]);
      expect(await listDeliveries(first.id)).toEqual([]);

      // 同じ回をもう一度実行しても、送信済みのものを未送信に戻さない
      await markSent();
      await generateNotifications(new Date(now), TEST_D1);
      expect(await findReminders(household.id)).toEqual([
        expect.objectContaining({ title, pushedAt: sentAt }),
      ]);
      expect(await listDeliveries(first.id)).toHaveLength(1);
      await db.delete(pushDeliveries);
    }
  });

  it.each(["done", "dismissed", "snoozed"] as const)(
    "リマインダーを %s にしたら、その回はもう送り直さない",
    async (status) => {
      const { household } = await setupHousehold(`応えた家（${status}）`, [
        "そら",
      ]);
      // JST 2026-10-02 08:00
      await generateNotifications(
        new Date("2026-10-01T23:00:00.000Z"),
        TEST_D1,
      );
      await db
        .update(notifications)
        .set({
          status,
          snoozedUntil:
            status === "snoozed" ? new Date("2026-10-02T23:10:00.000Z") : null,
        })
        .where(eq(notifications.householdId, household.id));
      const before = await findReminders(household.id);

      // JST 09:00
      await generateNotifications(
        new Date("2026-10-02T00:00:00.000Z"),
        TEST_D1,
      );
      expect(await findReminders(household.id)).toEqual(before);
    },
  );

  it("1 回目を作っていない回では、2 回目からのリマインダーを作らない（過ぎた時間を登録した直後など）", async () => {
    const { household } = await setupHousehold("あとから登録した家", ["そら"]);

    // JST 2026-10-03 10:30
    await generateNotifications(new Date("2026-10-03T01:30:00.000Z"), TEST_D1);
    expect(await listFeedingNotifications(household.id)).toEqual([]);
  });

  it("スケジュール実行の予定時刻より後に記録されていれば、遅れて実行してもリマインダーを出さない", async () => {
    const { household, householdCats } = await setupHousehold("遅れの家", [
      "くろ",
    ]);
    const [cat] = householdCats;
    // JST 2026-09-26 08:05 に記録した。08:00 の実行のステップが遅れ・再試行で、その後に進む
    await db.insert(feedingRecords).values({
      catId: cat.id,
      occurredAt: new Date("2026-09-26T08:05:00.000Z"),
    });

    // JST 08:00 の予定時刻で判定する（判定では 08:05 の記録はまだ先の記録として数えない）
    await generateNotifications(new Date("2026-09-25T23:00:00.000Z"), TEST_D1);
    expect(await listFeedingNotifications(household.id)).toEqual([]);
  });

  it("猫のいない家には通知しない", async () => {
    const { household } = await setupHousehold("猫のいない家", []);

    // JST 2026-09-23 07:00
    await generateNotifications(new Date("2026-09-22T22:00:00.000Z"), TEST_D1);
    expect(await listFeedingNotifications(household.id)).toEqual([]);
  });

  it("メモリーへ移した猫だけの家には通知しない", async () => {
    const { household, householdCats } = await setupHousehold("思い出の家", [
      "ふく",
    ]);
    await db
      .update(cats)
      .set({ memorialDate: "2026-09-01" })
      .where(eq(cats.id, householdCats[0].id));

    // JST 2026-09-24 07:00・08:00
    await generateNotifications(new Date("2026-09-23T22:00:00.000Z"), TEST_D1);
    await generateNotifications(new Date("2026-09-23T23:00:00.000Z"), TEST_D1);
    expect(await listFeedingNotifications(household.id)).toEqual([]);
  });
});

describe("generateNotifications（メモリーへ移した猫）", () => {
  it("誕生日・症状などの猫についての通知を作らない", async () => {
    const [cat] = await db
      .insert(cats)
      .values({
        name: "はな",
        sex: "female",
        birthDate: "2020-10-05",
        memorialDate: "2026-09-01",
      })
      .returning();
    await db.insert(symptoms).values({
      catId: cat.id,
      symptomType: "くしゃみ",
      onsetAt: new Date("2026-08-01T09:00:00.000Z"),
      status: "ongoing",
    });

    // JST 2026-10-05 18:00。誕生日で、症状の発症から 2 ヶ月
    await generateNotifications(new Date("2026-10-05T09:00:00.000Z"), TEST_D1);

    expect(
      await db
        .select()
        .from(notifications)
        .where(eq(notifications.catId, cat.id)),
    ).toEqual([]);
  });
});

/**
 * 記録を読んでから通知を INSERT するまでの間に、別のリクエストでごはんが記録されたり、
 * ごはんの時間が削除・オフにされたりした場合を、判定済みの候補を直接 INSERT することで再現する
 */
describe("insertHouseholdNotification", () => {
  async function setup() {
    const [household] = await db
      .insert(households)
      .values({ name: "確認の家" })
      .returning();
    const [cat] = await db
      .insert(cats)
      .values({ name: "はな", sex: "female", householdId: household.id })
      .returning();
    const [schedule] = await db
      .insert(feedingSchedules)
      .values({ householdId: household.id, time: "07:00" })
      .returning();
    const candidate = {
      householdId: household.id,
      kind: "feeding_not_recorded" as const,
      referenceId: schedule.id,
      dedupeKey: `household:${household.id}:feeding_not_recorded:${schedule.id}:2026-09-25`,
      dueAt: new Date("2026-09-25T08:00:00.000Z"),
      time: "07:00",
      reminderCount: 1,
      recordWindow: {
        start: new Date("2026-09-24T19:00:00.000Z"),
        end: new Date("2026-09-25T19:00:00.000Z"),
      },
    };
    const message = {
      title: "ごはんあげましたか？",
      body: "07:00のごはんの時間から1時間たちましたが、記録がありません。あげていたら記録しておきましょう",
      url: `/cats/${cat.id}/feeding-records/new`,
    };
    return { household, cat, schedule, candidate, message };
  }

  async function listByHousehold(householdId: string) {
    return db
      .select()
      .from(notifications)
      .where(eq(notifications.householdId, householdId));
  }

  it("条件を満たしていれば、家についての通知を作る", async () => {
    const { household, schedule, candidate, message } = await setup();
    // 範囲の終わりちょうどの記録は、範囲外として扱う
    const [otherCat] = await db
      .insert(cats)
      .values({ name: "そら", sex: "male", householdId: household.id })
      .returning();
    await db.insert(feedingRecords).values({
      catId: otherCat.id,
      occurredAt: candidate.recordWindow.end,
    });

    await insertHouseholdNotification(db, candidate, message);
    // 同じ dedupe_key では二重に作られない
    await insertHouseholdNotification(db, candidate, message);

    const rows = await listByHousehold(household.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      catId: null,
      householdId: household.id,
      kind: "feeding_not_recorded",
      referenceId: schedule.id,
      title: message.title,
      url: message.url,
      dueAt: candidate.dueAt,
      status: "pending",
      pushedAt: null,
    });
  });

  it("判定後に家の猫のごはんが記録されていれば、通知を作らない", async () => {
    const { household, cat, candidate, message } = await setup();
    await db.insert(feedingRecords).values({
      catId: cat.id,
      occurredAt: new Date("2026-09-25T08:00:00.000Z"),
    });

    await insertHouseholdNotification(db, candidate, message);

    expect(await listByHousehold(household.id)).toEqual([]);
  });

  it("判定した時刻より後でも、INSERT するまでに記録されていれば通知を作らない", async () => {
    // JST 08:00 に判定したリマインダーを、ステップの遅れ・再試行で JST 08:10 に INSERT する
    const { household, cat, candidate, message } = await setup();
    await db.insert(feedingRecords).values({
      catId: cat.id,
      occurredAt: new Date("2026-09-25T08:05:00.000Z"),
    });

    await insertHouseholdNotification(
      db,
      candidate,
      message,
      new Date("2026-09-24T23:10:00.000Z"),
    );

    expect(await listByHousehold(household.id)).toEqual([]);
  });

  it("INSERT する時点より後の記録（先の日時で入力されたもの）では、通知を止めない", async () => {
    const { household, cat, candidate, message } = await setup();
    await db.insert(feedingRecords).values({
      catId: cat.id,
      occurredAt: new Date("2026-09-25T09:00:00.000Z"),
    });

    // JST 08:10 に INSERT する。09:00 の記録はまだあげていない
    await insertHouseholdNotification(
      db,
      candidate,
      message,
      new Date("2026-09-24T23:10:00.000Z"),
    );

    expect(await listByHousehold(household.id)).toHaveLength(1);
  });

  it("判定後にごはんの時間が削除・オフにされていれば、通知を作らない", async () => {
    const deleted = await setup();
    await db
      .delete(feedingSchedules)
      .where(eq(feedingSchedules.id, deleted.schedule.id));
    await insertHouseholdNotification(db, deleted.candidate, deleted.message);
    expect(await listByHousehold(deleted.household.id)).toEqual([]);

    const disabled = await setup();
    await db
      .update(feedingSchedules)
      .set({ remindIfNotRecorded: false })
      .where(eq(feedingSchedules.id, disabled.schedule.id));
    await insertHouseholdNotification(db, disabled.candidate, disabled.message);
    expect(await listByHousehold(disabled.household.id)).toEqual([]);
  });

  it("判定後に家に猫がいなくなっていれば、通知を作らない", async () => {
    const { household, cat, candidate, message } = await setup();
    const [otherHousehold] = await db
      .insert(households)
      .values({ name: "引っ越し先の家" })
      .returning();
    await db
      .update(cats)
      .set({ householdId: otherHousehold.id })
      .where(eq(cats.id, cat.id));

    await insertHouseholdNotification(db, candidate, message);

    expect(await listByHousehold(household.id)).toEqual([]);
  });
});

/** 判定してから送り直すまでの間に、ごはんが記録された・ごはんの時間がオフにされた場合も、送り直さない */
describe("resendFeedingReminder", () => {
  async function setup() {
    const [household] = await db
      .insert(households)
      .values({ name: "送り直す家" })
      .returning();
    const [cat] = await db
      .insert(cats)
      .values({ name: "はな", sex: "female", householdId: household.id })
      .returning();
    const [schedule] = await db
      .insert(feedingSchedules)
      .values({ householdId: household.id, time: "07:00" })
      .returning();
    const first = {
      householdId: household.id,
      kind: "feeding_not_recorded" as const,
      referenceId: schedule.id,
      dedupeKey: `household:${household.id}:feeding_not_recorded:${schedule.id}:2026-09-25`,
      dueAt: new Date("2026-09-25T08:00:00.000Z"),
      time: "07:00",
      reminderCount: 1,
      recordWindow: {
        start: new Date("2026-09-24T19:00:00.000Z"),
        end: new Date("2026-09-26T07:00:00.000Z"),
      },
    };
    const message = { title: "1 回目", body: "本文", url: "/" };
    await insertHouseholdNotification(db, first, message);
    const second = {
      ...first,
      dueAt: new Date("2026-09-25T09:00:00.000Z"),
      reminderCount: 2,
    };
    const resend = () =>
      resendFeedingReminder(db, second, { ...message, title: "2 回目" });
    const readTitle = async () => {
      const [row] = await db
        .select({ title: notifications.title })
        .from(notifications)
        .where(eq(notifications.dedupeKey, first.dedupeKey));
      return row.title;
    };
    return { cat, schedule, resend, readTitle };
  }

  it("条件を満たしていれば、文言を書き換える", async () => {
    const { resend, readTitle } = await setup();
    await resend();
    expect(await readTitle()).toBe("2 回目");
  });

  it("判定後にごはんが記録されていれば、書き換えない", async () => {
    const { cat, resend, readTitle } = await setup();
    await db.insert(feedingRecords).values({
      catId: cat.id,
      occurredAt: new Date("2026-09-25T08:55:00.000Z"),
    });
    await resend();
    expect(await readTitle()).toBe("1 回目");
  });

  it("判定後にリマインダーがオフにされていれば、書き換えない", async () => {
    const { schedule, resend, readTitle } = await setup();
    await db
      .update(feedingSchedules)
      .set({ remindIfNotRecorded: false })
      .where(eq(feedingSchedules.id, schedule.id));
    await resend();
    expect(await readTitle()).toBe("1 回目");
  });
});

import { eq, getTableName, is } from "drizzle-orm";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import * as schema from "@/db/schema";
import type { TestDb } from "@/db/testing/testDb";

type TableDump = Record<string, Record<string, unknown>[]>;

/** すべてのテーブルの行を、テーブルの名前ごとに返す。何が消えて何が残ったかを確かめるため */
export async function dumpTables(db: TestDb): Promise<TableDump> {
  const dump: TableDump = {};
  for (const table of Object.values(schema)) {
    if (is(table, SQLiteTable)) {
      dump[getTableName(table)] = await db.select().from(table);
    }
  }
  return dump;
}

const NOW = new Date("2026-12-20T00:00:00Z");

/**
 * 家と、家・ねこに属するすべての種類の行を入れる。ID は `householdId` で始める。記録・写真・記録の出力は
 * `actorId` のユーザーが作ったものにする
 */
export async function insertFullHousehold(
  db: TestDb,
  {
    householdId,
    members,
    actorId,
  }: {
    householdId: string;
    members: { userId: string; role: "owner" | "member" }[];
    actorId: string;
  },
): Promise<void> {
  const id = (suffix: string) => `${householdId}-${suffix}`;
  const catId = id("cat");
  const record = { catId, occurredAt: NOW };

  await db
    .insert(schema.households)
    .values({ id: householdId, name: householdId });
  await db
    .insert(schema.householdMembers)
    .values(members.map((member) => ({ householdId, ...member })));
  await db
    .insert(schema.cats)
    .values({ id: catId, name: catId, sex: "female", householdId });
  await db.insert(schema.catHighlightCaches).values({
    catId,
    revision: 0,
    appVersion: "version",
    expiresAt: NOW,
    highlights: [],
  });

  // 家に属するもの
  await db.insert(schema.foodProducts).values({
    id: id("food"),
    name: "ごはん",
    kcalPer100g: 350,
    packageAmountG: 1000,
    nutritionType: "complete",
    textureType: "dry",
    householdId,
  });
  await db
    .insert(schema.feedingPresets)
    .values({ id: id("preset"), name: "朝ごはん", householdId });
  await db.insert(schema.feedingPresetItems).values({
    id: id("preset-item"),
    presetId: id("preset"),
    foodProductId: id("food"),
  });
  await db
    .insert(schema.feedingSchedules)
    .values({ id: id("schedule"), householdId, time: "08:00" });
  await db
    .insert(schema.memoLabels)
    .values({ id: id("label"), householdId, name: "ラベル" });
  await db.insert(schema.householdInvitations).values({
    id: id("invitation"),
    householdId,
    tokenHash: id("invitation"),
    createdByUserId: actorId,
    expiresAt: NOW,
    acceptedByUserId: actorId,
    acceptedAt: NOW,
  });
  await db.insert(schema.recordExports).values({
    id: id("export"),
    householdId,
    requestedByUserId: actorId,
    recordTypes: ["poop"],
    status: "completed",
    objectKey: id("export.zip"),
  });

  // ねこの記録。症状と通院は、互いを参照させる
  await db
    .insert(schema.feedingRecords)
    .values({ id: id("feeding"), ...record });
  await db.insert(schema.feedingRecordItems).values({
    id: id("feeding-item"),
    feedingRecordId: id("feeding"),
    foodProductId: id("food"),
  });
  await db
    .insert(schema.poopRecords)
    .values({ id: id("poop"), ...record, consistency: "normal" });
  await db.insert(schema.weightRecords).values({
    id: id("weight"),
    ...record,
    inputMethod: "direct",
    catWeightKg: 4,
  });
  await db.insert(schema.vomitRecords).values({ id: id("vomit"), ...record });
  await db.insert(schema.waterRecords).values({
    id: id("water"),
    ...record,
    measurementMethod: "scale",
    suppliedAmountMl: 100,
  });
  await db
    .insert(schema.shampooRecords)
    .values({ id: id("shampoo"), catId, performedAt: NOW });
  await db
    .insert(schema.brushingRecords)
    .values({ id: id("brushing"), catId, performedAt: NOW });
  await db
    .insert(schema.cleaningTargets)
    .values({ id: id("target"), catId, name: "トイレ", frequencyValue: 7 });
  await db.insert(schema.cleaningRecords).values({
    id: id("cleaning"),
    catId,
    cleaningTargetId: id("target"),
    performedAt: NOW,
  });
  await db
    .insert(schema.memoRecords)
    .values({ id: id("memo"), catId, content: "メモ" });
  await db
    .insert(schema.memoRecordLabels)
    .values({ memoRecordId: id("memo"), memoLabelId: id("label") });
  await db.insert(schema.symptoms).values({
    id: id("symptom"),
    catId,
    symptomType: "咳",
    onsetAt: NOW,
    status: "ongoing",
  });
  await db.insert(schema.hospitalVisits).values({
    id: id("visit"),
    catId,
    symptomId: id("symptom"),
    visitedAt: NOW,
    reason: "健診",
  });
  await db
    .update(schema.symptoms)
    .set({ hospitalVisitId: id("visit") })
    .where(eq(schema.symptoms.id, id("symptom")));
  await db.insert(schema.medications).values({
    id: id("medication"),
    catId,
    symptomId: id("symptom"),
    hospitalVisitId: id("visit"),
    name: "薬",
    doseAmount: "1 錠",
    dosesPerDay: 1,
    startDate: "2026-12-01",
  });
  await db.insert(schema.medicationDoses).values({
    id: id("dose"),
    ...record,
    medicationId: id("medication"),
  });
  await db.insert(schema.expenseRecords).values({
    id: id("expense"),
    householdId,
    spentAt: NOW,
    amountYen: 1000,
    category: "food",
  });
  await db
    .insert(schema.expenseRecordCats)
    .values({ expenseRecordId: id("expense"), catId });
  await db
    .insert(schema.expenseRecordHospitalVisits)
    .values({ expenseRecordId: id("expense"), hospitalVisitId: id("visit") });
  await db.insert(schema.recordChangeLogs).values([
    {
      id: id("log-poop"),
      recordType: "poop_record",
      recordId: id("poop"),
      action: "create",
      userId: actorId,
    },
    {
      id: id("log-expense"),
      recordType: "expense",
      recordId: id("expense"),
      action: "create",
      userId: actorId,
    },
  ]);

  // 写真・動画
  await db.insert(schema.mediaAssets).values(
    [
      { type: "cat_profile", recordId: catId, catId },
      { type: "poop_record", recordId: id("poop"), catId },
      { type: "expense", recordId: id("expense"), catId: null },
      { type: "food_product", recordId: id("food"), catId: null },
    ].map(({ type, ...media }) => ({
      ...media,
      id: id(`media-${type}`),
      recordType: type,
      objectKey: id(`media-${type}`),
      thumbnailObjectKey: id(`thumbnail-${type}`),
      mimeType: "image/jpeg",
      uploadedByUserId: actorId,
    })),
  );
  await db
    .update(schema.cats)
    .set({ profileMediaAssetId: id("media-cat_profile") })
    .where(eq(schema.cats.id, catId));
  await db.insert(schema.aiEvaluations).values({
    id: id("evaluation"),
    recordType: "poop_record",
    recordId: id("poop"),
    model: "model",
    promptVersion: "1",
    aiOutput: {},
    evaluatedAt: NOW,
    mediaAssetId: id("media-poop_record"),
  });

  // 通知
  await db.insert(schema.notificationSettings).values({
    id: id("setting"),
    catId,
    kind: "birthday_yearly",
  });
  await db.insert(schema.notifications).values([
    { ...notification(id("notification-cat")), catId },
    { ...notification(id("notification-household")), householdId },
  ]);
}

function notification(id: string) {
  return {
    id,
    kind: "birthday_yearly",
    dedupeKey: id,
    title: "通知",
    body: "本文",
    url: "/",
    dueAt: NOW,
  } as const;
}

/** ユーザーに属するすべての種類の行（ログイン・通知・外部接続・お問い合わせなど）を入れる */
export async function insertAccountRows(
  db: TestDb,
  userId: string,
): Promise<void> {
  const id = (suffix: string) => `${userId}-${suffix}`;
  await db.insert(schema.mediaAssets).values(
    ["user_icon", "pending"].map((recordType) => ({
      id: id(recordType),
      recordType,
      recordId: recordType === "user_icon" ? userId : id("draft"),
      objectKey: id(recordType),
      mimeType: "image/jpeg",
      uploadedByUserId: userId,
    })),
  );
  await db
    .update(schema.users)
    .set({ iconMediaAssetId: id("user_icon") })
    .where(eq(schema.users.id, userId));
  await db
    .insert(schema.sessions)
    .values({ tokenHash: id("session"), userId, expiresAt: NOW });
  await db.insert(schema.loginSessions).values({
    userId,
    sessionTokenHash: id("session"),
    sessionExpiresAt: NOW,
    refreshTokenHash: id("refresh"),
    refreshExpiresAt: NOW,
    refreshedAt: NOW,
  });
  await db.insert(schema.appLoginCodes).values({
    codeHash: id("code"),
    userId,
    codeChallenge: "challenge",
    redirectUri: "app.canshi:/login/callback",
    expiresAt: NOW,
  });
  await db.insert(schema.pushSubscriptions).values({
    id: id("push"),
    endpoint: `https://push.example/${userId}`,
    p256dh: "key",
    auth: "auth",
    userId,
  });
  await db
    .insert(schema.pushTestRequests)
    .values({ id: id("push-test"), subscriptionId: id("push") });
  await db
    .insert(schema.notifications)
    .values({ ...notification(id("notification")), userId });
  await db.insert(schema.pushDeliveries).values({
    id: id("push-delivery"),
    notificationId: id("notification"),
    subscriptionId: id("push"),
  });
  await db.insert(schema.emailSubscriptions).values({ userId });
  await db
    .insert(schema.emailDeliveries)
    .values({ notificationId: id("notification"), userId });
  await db.insert(schema.apiTokens).values({
    id: id("token"),
    userId,
    name: "トークン",
    tokenHash: id("token"),
  });
  await db.insert(schema.apiAccessLogs).values({
    id: id("access"),
    apiTokenId: id("token"),
    method: "GET",
    path: "/api/v2/graphql#cats",
    status: 200,
  });
  await db
    .insert(schema.calendarFeeds)
    .values({ id: id("feed"), userId, tokenHash: id("feed") });
  await db.insert(schema.oauthKvEntries).values([
    { key: `grant:${userId}:grant`, value: "{}" },
    { key: `token:${userId}:grant:token`, value: "{}" },
  ]);
  await db
    .insert(schema.mcpPermissions)
    .values({ userId, clientId: id("client") });
  await db
    .insert(schema.mcpConnectionUsages)
    .values({ userId, grantId: id("grant"), lastUsedAt: NOW });
  await db.insert(schema.inquiries).values({
    id: id("inquiry"),
    userId,
    lastMessageSender: "user",
    lastMessageAt: NOW,
  });
  await db.insert(schema.inquiryMessages).values({
    id: id("message"),
    inquiryId: id("inquiry"),
    sender: "user",
    body: "本文",
  });
}

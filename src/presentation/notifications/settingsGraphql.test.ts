// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cats,
  cleaningTargets,
  notificationSettings,
  type User,
} from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;

const target = (id: string, catId: string, name: string) => ({
  id,
  catId,
  name,
  frequencyValue: 7,
  frequencyUnit: "days" as const,
});

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  await db
    .insert(cleaningTargets)
    .values([
      target("sand", "cat-1", "猫砂"),
      target("bowl", "cat-1", "食器"),
      target("others", "other", "よそのトイレ"),
    ]);
});

const SETTINGS = `notificationSettings {
  birthdayYearlyEnabled birthdayHalfYearEnabled daysMilestoneEnabled
  shampooElapsedEnabled shampooElapsedMonths
  weightMeasurementEnabled weightMeasurementDays symptomOngoingEnabled
  cleaningTargets { cleaningTarget { id name } enabled }
}`;
const DEFAULTS = {
  birthdayYearlyEnabled: true,
  birthdayHalfYearEnabled: true,
  daysMilestoneEnabled: true,
  shampooElapsedEnabled: true,
  shampooElapsedMonths: 2,
  weightMeasurementEnabled: true,
  weightMeasurementDays: 14,
  symptomOngoingEnabled: true,
  cleaningTargets: [
    { cleaningTarget: { id: "sand", name: "猫砂" }, enabled: true },
    { cleaningTarget: { id: "bowl", name: "食器" }, enabled: true },
  ],
};

const update = (catId: string, input: object) =>
  executeGraphql(
    user,
    `mutation ($catId: ID!, $input: UpdateCatNotificationSettingsInput!) {
      updateCatNotificationSettings(catId: $catId, input: $input) { cat { id ${SETTINGS} } }
    }`,
    { catId, input },
  );

describe("ねこごとの通知の設定", () => {
  it("設定したことがなければ既定の値を返し、指定した項目だけを変える", async () => {
    const { data } = await executeGraphql(
      user,
      `{ cat(id: "cat-1") { ${SETTINGS} } }`,
    );
    expect(data.cat.notificationSettings).toEqual(DEFAULTS);

    const changed = {
      ...DEFAULTS,
      daysMilestoneEnabled: false,
      weightMeasurementDays: 30,
      cleaningTargets: [
        DEFAULTS.cleaningTargets[0],
        { ...DEFAULTS.cleaningTargets[1], enabled: false },
      ],
    };
    const first = await update("cat-1", {
      daysMilestoneEnabled: false,
      weightMeasurementDays: 30,
      cleaningTargets: [{ cleaningTargetId: "bowl", enabled: false }],
    });
    expect(first.data.updateCatNotificationSettings.cat).toEqual({
      id: "cat-1",
      notificationSettings: changed,
    });

    // 前に変えた項目は、そのまま残る
    const second = await update("cat-1", { shampooElapsedEnabled: false });
    expect(
      second.data.updateCatNotificationSettings.cat.notificationSettings,
    ).toEqual({ ...changed, shampooElapsedEnabled: false });
  });

  it("画面と同じ文言のエラーを、項目ごとに返す", async () => {
    const invalid = await update("cat-1", {
      shampooElapsedMonths: 0,
      weightMeasurementDays: -1,
    });
    expect(errorCodeOf(invalid)).toBe("BAD_USER_INPUT");
    expect(invalid.errors?.[0].extensions.fieldErrors).toEqual({
      shampooElapsedMonths: [
        "シャンプーの経過月数は0より大きい値を入力してください",
      ],
      weightMeasurementDays: [
        "体重測定の日数は0より大きい値を入力してください",
      ],
    });

    const unknown = await update("cat-1", {
      cleaningTargets: [{ cleaningTargetId: "others", enabled: false }],
    });
    expect(unknown.errors?.[0].extensions.fieldErrors).toEqual({
      cleaningTargets: ["掃除対象が見つかりませんでした"],
    });
    expect(await db.select().from(notificationSettings)).toEqual([]);
  });

  it("別の家の猫・メモリーへ移した猫の設定は変えない", async () => {
    const other = await update("other", { daysMilestoneEnabled: false });
    expect(errorCodeOf(other)).toBe("NOT_FOUND");
    expect(other.errors?.[0].message).toBe(
      (await update("none", {})).errors?.[0].message,
    );
    expect(errorCodeOf(await update("memorial", {}))).toBe("FORBIDDEN");
    expect(await db.select().from(notificationSettings)).toEqual([]);
  });

  it("猫が増えても、D1 への往復は増えない", async () => {
    const readAll = () => executeGraphql(user, `{ cats { id ${SETTINGS} } }`);
    queries.length = 0;
    expect((await readAll()).errors).toBe(undefined);
    const queryCount = queries.length;

    await db.insert(cats).values({
      id: "cat-2",
      name: "みけ",
      sex: "female",
      householdId: "house-1",
    });
    await db
      .insert(cleaningTargets)
      .values(target("cat-2-sand", "cat-2", "砂"));
    await update("cat-2", { birthdayYearlyEnabled: false });
    queries.length = 0;
    const { data } = await readAll();

    expect(queries).toHaveLength(queryCount);
    expect(
      Object.fromEntries(
        data.cats.map(
          (cat: {
            id: string;
            notificationSettings: { birthdayYearlyEnabled: boolean };
          }) => [cat.id, cat.notificationSettings.birthdayYearlyEnabled],
        ),
      ),
    ).toEqual({ "cat-1": true, "cat-2": false, memorial: true });
  });
});

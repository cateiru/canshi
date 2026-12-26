// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import {
  createTestDb,
  requireD1Argument,
  type TestDb,
} from "@/db/testing/testDb";
import { getAccountDeletionPlan } from "./queries";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const D1 = {} as D1Database;

let db: TestDb;

beforeEach(async () => {
  ({ db } = await createTestDb());
  await db.insert(schema.mediaAssets).values({
    id: "icon",
    recordType: "user_icon",
    recordId: "family",
    objectKey: "icon",
    mimeType: "image/jpeg",
  });
  await db.insert(schema.users).values([
    { id: "me", name: "わたし" },
    { id: "family", name: "家族", iconMediaAssetId: "icon" },
    { id: "parent", name: "親" },
  ]);
  // 並べ替えを確かめるため、扱いの順（削除・引き継ぎ・抜ける）とは逆に入れる
  const householdIds = ["parents", "shared", "solo"];
  await db
    .insert(schema.households)
    .values(householdIds.map((id) => ({ id, name: id })));
  await db.insert(schema.householdMembers).values([
    { householdId: "parents", userId: "parent", role: "owner" },
    { householdId: "parents", userId: "me", role: "member" },
    { householdId: "shared", userId: "me", role: "owner" },
    { householdId: "shared", userId: "family", role: "member" },
    { householdId: "solo", userId: "me", role: "owner" },
  ]);
  await db.insert(schema.cats).values(
    householdIds.map((householdId) => ({
      id: `${householdId}-cat`,
      name: `${householdId}-cat`,
      sex: "male" as const,
      householdId,
    })),
  );
});

describe("getAccountDeletionPlan", () => {
  it("自分だけの家は消し、自分がオーナーの家は引き継ぎ、ほかの人の家からは抜ける", async () => {
    const { households } = await requireD1Argument(() =>
      getAccountDeletionPlan("me", D1),
    );
    expect(households).toEqual([
      {
        id: "solo",
        name: "solo",
        action: "delete",
        cats: [{ id: "solo-cat", name: "solo-cat" }],
        successorCandidates: [],
      },
      {
        id: "shared",
        name: "shared",
        action: "transfer",
        cats: [],
        successorCandidates: [
          expect.objectContaining({
            userId: "family",
            name: "家族",
            iconMediaAssetId: "icon",
          }),
        ],
      },
      {
        id: "parents",
        name: "parents",
        action: "leave",
        cats: [],
        successorCandidates: [],
      },
    ]);
  });

  it("家やねこの名前を変えても版は変わらず、ねこ・家・家族が変わると版も変わる", async () => {
    const version = async () =>
      (await getAccountDeletionPlan("me", D1)).version;
    const before = await version();
    await db.update(schema.cats).set({ name: "たま" });
    await db.update(schema.households).set({ name: "家" });
    expect(await version()).toBe(before);

    await db
      .insert(schema.cats)
      .values({ id: "new", name: "new", sex: "male", householdId: "solo" });
    const withCat = await version();
    expect(withCat).not.toBe(before);
    await db
      .insert(schema.householdMembers)
      .values({ householdId: "solo", userId: "family" });
    expect(await version()).not.toBe(withCat);
  });
});

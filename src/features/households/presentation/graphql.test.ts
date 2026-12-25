// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cats,
  foodProducts,
  householdInvitations,
  householdMembers,
  households,
  mediaAssets,
  type User,
  users,
} from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { createFakeBucket } from "@/features/media/testing/fakeBucket";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;
/** 家1 のメンバー（オーナーではない） */
let family: User;
/** 家1 に所属していない人 */
let stranger: User;
let r2: ReturnType<typeof createFakeBucket>;

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  const find = async (id: string) =>
    (await db.select().from(users).where(eq(users.id, id)))[0];
  family = await find("family");
  stranger = await find("user-2");
  r2 = createFakeBucket();
});

const executeAs = (
  as: User,
  query: string,
  variables?: Record<string, unknown>,
  env = {},
) =>
  executeGraphql(as, query, variables, {
    env: { MEDIA_BUCKET: r2.bucket, ...env },
  });
const execute = (query: string, variables?: Record<string, unknown>) =>
  executeAs(user, query, variables);

const HOUSEHOLD = `query ($id: ID!) {
  household(id: $id) {
    id name viewerRole
    cats { id }
    members { userId name role iconMediaAssetId }
    invitations { id createdByName }
  }
}`;
const CREATE = `mutation ($name: String!) {
  createHousehold(input: { name: $name }) { household { id name viewerRole members { userId } } }
}`;
const RENAME = `mutation ($id: ID!, $name: String) {
  updateHousehold(id: $id, input: { name: $name }) { household { name } }
}`;
const DELETE = `mutation ($id: ID!) { deleteHousehold(id: $id) }`;
const REMOVE_MEMBER = `mutation ($id: ID!, $userId: ID!) {
  removeHouseholdMember(householdId: $id, userId: $userId) { household { members { userId } } }
}`;
const TRANSFER = `mutation ($id: ID!, $userId: ID!) {
  transferHouseholdOwnership(householdId: $id, userId: $userId) {
    household { viewerRole members { userId role } invitations { id } }
  }
}`;
const LEAVE = `mutation ($id: ID!) { leaveHousehold(id: $id) }`;
const INVITE = `mutation ($id: ID!) { createHouseholdInvitation(householdId: $id) { path expiresAt } }`;
const REVOKE = `mutation ($id: ID!, $invitationId: ID!) {
  revokeHouseholdInvitation(householdId: $id, id: $invitationId)
}`;
const PREVIEW = `query ($token: String!) {
  householdInvitation(token: $token) {
    status householdId householdName createdByName createdByIconUrl expiresAt
  }
}`;
const ACCEPT = `mutation ($token: String!) {
  acceptHouseholdInvitation(token: $token) { household { id viewerRole cats { id } } }
}`;

/** 家1 への招待を発行し、URL のトークンを返す */
async function invite(): Promise<string> {
  const { data } = await execute(INVITE, { id: "house-1" });
  return data.createHouseholdInvitation.path.replace("/invitations/", "");
}

describe("家の読み取り", () => {
  it("所属する家だけを、ねことメンバーとあわせて返す", async () => {
    const { data } = await execute(
      `{ households { id name viewerRole cats { id household { id } } members { userId } } }`,
    );
    expect(data.households).toEqual([
      {
        id: "house-1",
        name: "家1",
        viewerRole: "OWNER",
        cats: expect.arrayContaining([
          { id: "cat-1", household: { id: "house-1" } },
          { id: "memorial", household: { id: "house-1" } },
        ]),
        members: [{ userId: "user-1" }, { userId: "family" }],
      },
    ]);
  });

  it("招待の一覧はオーナーだけが読め、ほかのメンバーでは null になる", async () => {
    await invite();
    const asOwner = await execute(HOUSEHOLD, { id: "house-1" });
    expect(asOwner.data.household).toMatchObject({
      viewerRole: "OWNER",
      members: [
        { userId: "user-1", name: "ユーザー1", role: "OWNER" },
        { userId: "family", name: "家族", role: "MEMBER" },
      ],
      invitations: [{ createdByName: "ユーザー1" }],
    });
    const asMember = await executeAs(family, HOUSEHOLD, { id: "house-1" });
    expect(asMember.data.household).toMatchObject({
      viewerRole: "MEMBER",
      invitations: null,
    });
  });

  it("家の数によらず、ねこ・メンバー・招待をそれぞれ 1 回で読む", async () => {
    await execute(CREATE, { name: "家3" });
    queries.length = 0;
    const { data, errors } = await execute(
      `{ households { id cats { id household { name } } members { userId } invitations { id } } }`,
    );
    expect(errors).toBeUndefined();
    expect(data.households).toHaveLength(2);
    // 家の一覧・ねこ・メンバー・招待と、ねこの家
    expect(queries).toHaveLength(5);
  });
});

describe("家の作成・名前の変更・削除", () => {
  it("作成した人がオーナーになる。名前は画面と同じ規則で確かめる", async () => {
    const { data } = await execute(CREATE, { name: "  別荘 " });
    expect(data.createHousehold.household).toEqual({
      id: expect.any(String),
      name: "別荘",
      viewerRole: "OWNER",
      members: [{ userId: "user-1" }],
    });

    for (const [name, message] of [
      [" ", "家の名前を入力してください"],
      ["あ".repeat(51), "家の名前は50文字以内で入力してください"],
    ]) {
      for (const result of [
        await execute(CREATE, { name }),
        await execute(RENAME, { id: "house-1", name }),
      ]) {
        expect(result.errors?.[0].extensions).toEqual({
          code: "BAD_USER_INPUT",
          fieldErrors: { name: [message] },
        });
      }
    }
  });

  it("名前を変えられるのはオーナーだけ。省略すると変わらない", async () => {
    const renamed = await execute(RENAME, { id: "house-1", name: "わが家" });
    expect(renamed.data.updateHousehold.household.name).toBe("わが家");
    const unchanged = await execute(RENAME, { id: "house-1" });
    expect(unchanged.data.updateHousehold.household.name).toBe("わが家");

    const { errors } = await executeAs(family, RENAME, {
      id: "house-1",
      name: "のっとり",
    });
    expect(errors?.[0]).toMatchObject({
      message: "家の名前を変えられるのはオーナーだけです",
      extensions: { code: "FORBIDDEN" },
    });
  });

  it("ねこのいる家・オーナーでない家は削除できない", async () => {
    const withCats = await execute(DELETE, { id: "house-1" });
    expect(withCats.errors?.[0]).toMatchObject({
      message:
        "この家にはねこがいるため削除できません。先にこの家のねこをすべて削除してください。",
      extensions: { code: "CONFLICT" },
    });

    await db.delete(cats).where(eq(cats.householdId, "house-1"));
    const asMember = await executeAs(family, DELETE, { id: "house-1" });
    expect(asMember.errors?.[0]).toMatchObject({
      message: "家を削除できるのはオーナーだけです",
      extensions: { code: "FORBIDDEN" },
    });
  });

  it("家を、ごはん商品の画像ごと削除する", async () => {
    await db.delete(cats).where(eq(cats.householdId, "house-1"));
    await db.insert(foodProducts).values({
      id: "food",
      householdId: "house-1",
      name: "カリカリ",
      kcalPer100g: 350,
      packageAmountG: 1500,
      nutritionType: "complete",
      textureType: "dry",
    });
    await db.insert(mediaAssets).values({
      id: "food-image",
      recordType: "food_product",
      recordId: "food",
      objectKey: "food-image",
      mimeType: "image/webp",
    });
    r2.keys.add("food-image");

    expect(await execute(DELETE, { id: "house-1" })).toEqual({
      data: { deleteHousehold: "house-1" },
    });
    expect(
      await db.select().from(households).where(eq(households.id, "house-1")),
    ).toEqual([]);
    expect([...r2.keys]).toEqual([]);
  });
});

describe("メンバーとオーナー", () => {
  it("オーナーが、自分以外のメンバーを外す", async () => {
    const asMember = await executeAs(family, REMOVE_MEMBER, {
      id: "house-1",
      userId: "user-1",
    });
    expect(errorCodeOf(asMember)).toBe("FORBIDDEN");
    const self = await execute(REMOVE_MEMBER, {
      id: "house-1",
      userId: "user-1",
    });
    expect(errorCodeOf(self)).toBe("CONFLICT");

    const { data } = await execute(REMOVE_MEMBER, {
      id: "house-1",
      userId: "family",
    });
    expect(data.removeHouseholdMember.household.members).toEqual([
      { userId: "user-1" },
    ]);
    // 外した人からは、家もねこも見えなくなる
    const removed = await executeAs(family, HOUSEHOLD, { id: "house-1" });
    expect(errorCodeOf(removed)).toBe("NOT_FOUND");
  });

  it("オーナーを譲ると、譲った人は一般のメンバーになる", async () => {
    const outside = await execute(TRANSFER, {
      id: "house-1",
      userId: "user-2",
    });
    expect(errorCodeOf(outside)).toBe("CONFLICT");

    const { data } = await execute(TRANSFER, {
      id: "house-1",
      userId: "family",
    });
    expect(data.transferHouseholdOwnership.household).toEqual({
      viewerRole: "MEMBER",
      members: [
        { userId: "family", role: "OWNER" },
        { userId: "user-1", role: "MEMBER" },
      ],
      invitations: null,
    });
    const again = await execute(TRANSFER, { id: "house-1", userId: "user-1" });
    expect(errorCodeOf(again)).toBe("FORBIDDEN");
  });

  it("メンバーは抜けられ、オーナーは抜けられない", async () => {
    const asOwner = await execute(LEAVE, { id: "house-1" });
    expect(asOwner.errors?.[0]).toMatchObject({
      message:
        "家から抜けられませんでした。オーナーは、先にほかのメンバーへオーナーを移譲してください",
      extensions: { code: "CONFLICT" },
    });
    expect(await executeAs(family, LEAVE, { id: "house-1" })).toEqual({
      data: { leaveHousehold: "house-1" },
    });
    const members = await db
      .select()
      .from(householdMembers)
      .where(eq(householdMembers.householdId, "house-1"));
    expect(members.map(({ userId }) => userId)).toEqual(["user-1"]);
  });
});

describe("家への招待", () => {
  it("発行した URL を開いた人に、招待の内容を見せて、参加できる", async () => {
    await db.insert(mediaAssets).values({
      id: "icon",
      recordType: "user_icon",
      recordId: "user-1",
      objectKey: "icon",
      mimeType: "image/webp",
    });
    await db
      .update(users)
      .set({ iconMediaAssetId: "icon" })
      .where(eq(users.id, "user-1"));
    const token = await invite();

    const preview = await executeAs(stranger, PREVIEW, { token });
    expect(preview.data.householdInvitation).toEqual({
      status: "VALID",
      householdId: null,
      householdName: "家1",
      createdByName: "ユーザー1",
      createdByIconUrl: `/invitations/${token}/inviter-icon?v=icon`,
      expiresAt: expect.any(String),
    });

    const accepted = await executeAs(stranger, ACCEPT, { token });
    expect(accepted.data.acceptHouseholdInvitation.household).toMatchObject({
      id: "house-1",
      viewerRole: "MEMBER",
    });
    expect(accepted.data.acceptHouseholdInvitation.household.cats).toHaveLength(
      2,
    );

    const again = await executeAs(stranger, PREVIEW, { token });
    expect(again.data.householdInvitation).toEqual({
      status: "MEMBER",
      householdId: "house-1",
      householdName: "家1",
      createdByName: null,
      createdByIconUrl: null,
      expiresAt: null,
    });
  });

  it("使えない招待では、理由を区別せず、家の名前も見せない", async () => {
    const used = await invite();
    await db.insert(users).values({ id: "guest", name: "お客さん" });
    const [guest] = await db.select().from(users).where(eq(users.id, "guest"));
    await executeAs(guest, ACCEPT, { token: used });
    const expired = await invite();
    await db
      .update(householdInvitations)
      .set({ expiresAt: new Date("2020-01-01T00:00:00Z") })
      .where(eq(householdInvitations.householdId, "house-1"));

    for (const token of [used, expired, "missing"]) {
      const { data } = await executeAs(stranger, PREVIEW, { token });
      expect(data.householdInvitation).toEqual({
        status: "INVALID",
        householdId: null,
        householdName: null,
        createdByName: null,
        createdByIconUrl: null,
        expiresAt: null,
      });
      const accepted = await executeAs(stranger, ACCEPT, { token });
      expect(accepted.errors?.[0]).toMatchObject({
        message:
          "家に参加できませんでした。招待 URL の期限が切れているか、すでに使われています",
        extensions: { code: "CONFLICT" },
      });
    }
  });

  it("招待を無効にすると、URL が使えなくなる", async () => {
    const token = await invite();
    const { data } = await execute(HOUSEHOLD, { id: "house-1" });
    const [{ id: invitationId }] = data.household.invitations;

    const asMember = await executeAs(family, REVOKE, {
      id: "house-1",
      invitationId,
    });
    expect(errorCodeOf(asMember)).toBe("FORBIDDEN");
    expect(await execute(REVOKE, { id: "house-1", invitationId })).toEqual({
      data: { revokeHouseholdInvitation: invitationId },
    });
    const missing = await execute(REVOKE, { id: "house-1", invitationId });
    expect(errorCodeOf(missing)).toBe("CONFLICT");
    const preview = await executeAs(stranger, PREVIEW, { token });
    expect(preview.data.householdInvitation.status).toBe("INVALID");
  });

  it("発行できるのはオーナーだけで、画面と同じ制限で数える", async () => {
    const asMember = await executeAs(family, INVITE, { id: "house-1" });
    expect(asMember.errors?.[0]).toMatchObject({
      message: "招待 URL を発行できるのはオーナーだけです",
      extensions: { code: "FORBIDDEN" },
    });

    const limit = vi.fn(async (_options: { key: string }) => ({
      success: false,
    }));
    const limited = await executeAs(
      user,
      INVITE,
      { id: "house-1" },
      { ACTION_RATE_LIMITER: { limit } },
    );
    expect(limited.errors?.[0]).toMatchObject({
      message:
        "短い時間に操作が集中しています。1 分ほど待ってから、もう一度お試しください",
      extensions: { code: "RATE_LIMITED" },
    });
    expect(limit.mock.calls[0][0].key).toMatch(/^invitation-issue:.*user-1/);
    expect(await db.select().from(householdInvitations)).toEqual([]);
  });
});

it("所属していない家は、存在しない家と同じ応答になり、何も変わらない", async () => {
  for (const [query, variables] of [
    [HOUSEHOLD, {}],
    [RENAME, { name: "のっとり" }],
    [DELETE, {}],
    [REMOVE_MEMBER, { userId: "user-2" }],
    [TRANSFER, { userId: "user-1" }],
    [LEAVE, {}],
    [INVITE, {}],
    [REVOKE, { invitationId: "x" }],
  ] as const) {
    const other = await execute(query, { id: "house-2", ...variables });
    const missing = await execute(query, { id: "missing", ...variables });
    expect(errorCodeOf(other)).toBe("NOT_FOUND");
    expect(other.errors?.[0]).toMatchObject({
      message: "家が見つかりませんでした",
      extensions: missing.errors?.[0].extensions,
    });
    expect(missing.errors?.[0].message).toBe("家が見つかりませんでした");
  }
  const [house] = await db
    .select()
    .from(households)
    .where(eq(households.id, "house-2"));
  expect(house.name).toBe("ほかの人の家");
});

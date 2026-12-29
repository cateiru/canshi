// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCatForUser } from "@/application/cats/mutations";
import {
  type Cat,
  cats,
  mediaAssets,
  poopRecords,
  type User,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { createFakeBucket } from "@/features/media/testing/fakeBucket";
import { parseCatForm } from "./formValues";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;
let r2: ReturnType<typeof createFakeBucket>;

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  r2 = createFakeBucket();
});

const execute = (query: string, variables?: Record<string, unknown>) =>
  executeGraphql(user, query, variables, { env: { MEDIA_BUCKET: r2.bucket } });

const PROFILE = `
  id name sex birthDate birthDatePrecision breed adoptedAt neuterStatus coatColor memorialDate
  profileImage { id url }
`;
const CREATE = `mutation ($input: CreateCatInput!) {
  createCat(input: $input) { cat { ${PROFILE} } mediaError { code } }
}`;
const UPDATE = `mutation ($id: ID!, $input: UpdateCatInput!) {
  updateCat(id: $id, input: $input) { cat { ${PROFILE} } mediaError { code message } }
}`;
const NEUTERED = `mutation ($id: ID!) { markCatNeutered(id: $id) { cat { id neuterStatus } } }`;
const MEMORIALIZE = `mutation ($id: ID!, $date: LocalDate!) {
  memorializeCat(id: $id, memorialDate: $date) { cat { id memorialDate } }
}`;
const RESTORE = `mutation ($id: ID!) { restoreCatFromMemorial(id: $id) { cat { id memorialDate } } }`;
const DELETE = `mutation ($id: ID!) { deleteCat(id: $id) }`;

const INPUT = {
  name: "  みけ ",
  sex: "FEMALE",
  birthDate: "2020-05-01",
  birthDatePrecision: "MONTH",
  breed: "三毛猫",
  adoptedAt: "2020-08-10",
  neuterStatus: "INTACT",
  coatColor: "DARK_BROWN",
};

async function findCat(id: string): Promise<Cat | undefined> {
  const [cat] = await db.select().from(cats).where(eq(cats.id, id));
  return cat;
}

/** 下書き・プロフィール画像の 1 枚 */
async function insertImage(id: string, values = {}) {
  await db.insert(mediaAssets).values({
    id,
    uploadedByUserId: "user-1",
    recordType: "pending",
    recordId: id,
    objectKey: id,
    mimeType: "image/webp",
    ...values,
  });
  r2.keys.add(id);
}

describe("ねこの登録", () => {
  it("画面のフォームで登録したときと同じ値になる", async () => {
    const { data, errors } = await execute(CREATE, {
      input: { ...INPUT, householdId: "house-1" },
    });

    expect(errors).toBeUndefined();
    const { cat, mediaError } = data.createCat;
    expect(mediaError).toBeNull();
    expect(cat).toEqual({
      ...INPUT,
      id: expect.any(String),
      name: "みけ",
      memorialDate: null,
      profileImage: null,
    });

    const form = parseCatForm({
      name: "  みけ ",
      sex: "female",
      birthDatePrecision: "month",
      birthDate: null,
      birthYear: "2020",
      birthMonth: "5",
      breed: "三毛猫",
      adoptedAt: "2020-08-10",
      neuterStatus: "intact",
      coatColor: "dark_brown",
    });
    if (!form.success) {
      throw new Error("フォームの値が正しくありません");
    }
    const formId = await createCatForUser(
      "user-1",
      {
        ...form.data,
        householdId: "house-1",
      },
      TEST_D1,
    );
    const ignored = { id: null, createdAt: null, updatedAt: null };
    expect({ ...(await findCat(cat.id)), ...ignored }).toEqual({
      ...(await findCat(formId as string)),
      ...ignored,
    });
  });

  it("必須の項目だけでも登録できる", async () => {
    const { data } = await execute(CREATE, {
      input: { householdId: "house-1", name: "とら", sex: "UNKNOWN" },
    });
    expect(data.createCat.cat).toMatchObject({
      name: "とら",
      birthDate: null,
      birthDatePrecision: "DAY",
      breed: null,
      coatColor: null,
    });
  });

  it("所属していない家と存在しない家には登録できず、同じ応答になる", async () => {
    const results = await Promise.all(
      ["house-2", "missing"].map((householdId) =>
        execute(CREATE, { input: { ...INPUT, householdId } }),
      ),
    );
    for (const { errors } of results) {
      expect(errors?.[0].extensions).toEqual({
        code: "BAD_USER_INPUT",
        fieldErrors: { householdId: ["所属している家を選択してください"] },
      });
    }
    expect(await db.select().from(cats)).toHaveLength(3);
  });

  it("入力のエラーを、画面と同じ文言で項目ごとに返す", async () => {
    const { errors } = await execute(CREATE, {
      input: {
        householdId: "house-1",
        name: " ",
        sex: "MALE",
        birthDate: "2020-13-01",
        birthDatePrecision: "MONTH",
        breed: "あ".repeat(51),
        adoptedAt: "きのう",
      },
    });
    expect(errors?.[0].extensions.fieldErrors).toEqual({
      name: ["名前を入力してください"],
      birthDate: ["生まれた月を選択してください"],
      breed: ["猫種は50文字以内で入力してください"],
      adoptedAt: ["お迎え日の形式が正しくありません"],
    });

    for (const birthDatePrecision of ["DAY", "YEAR"]) {
      const { errors } = await execute(CREATE, {
        input: {
          householdId: "house-1",
          name: "とら",
          sex: "MALE",
          birthDate: "2020",
          birthDatePrecision,
        },
      });
      expect(errors?.[0].extensions.fieldErrors).toEqual({
        birthDate: ["生年月日の形式が正しくありません"],
      });
    }
  });
});

describe("ねこの編集", () => {
  it("省略した項目は変えず、null にした項目は空にする", async () => {
    const created = await execute(CREATE, {
      input: { ...INPUT, householdId: "house-1" },
    });
    const { id } = created.data.createCat.cat;

    const renamed = await execute(UPDATE, { id, input: { name: "ミケ" } });
    expect(renamed.data.updateCat.cat).toEqual({
      ...created.data.createCat.cat,
      name: "ミケ",
    });

    const cleared = await execute(UPDATE, {
      id,
      input: { birthDate: null, breed: null, coatColor: null },
    });
    expect(cleared.data.updateCat.cat).toMatchObject({
      name: "ミケ",
      birthDate: null,
      breed: null,
      coatColor: null,
      adoptedAt: "2020-08-10",
    });

    const { errors } = await execute(UPDATE, { id, input: { name: null } });
    expect(errors?.[0].extensions.fieldErrors).toEqual({
      name: ["名前を入力してください"],
    });
  });

  it("プロフィール画像を付け替え、null で外す。前の画像は R2 からも消す", async () => {
    await insertImage("image-1");
    await insertImage("image-2");
    const setImage = async (profileImageId?: string | null) => {
      const { data, errors } = await execute(UPDATE, {
        id: "cat-1",
        input: { profileImageId },
      });
      expect(errors).toBeUndefined();
      expect(data.updateCat.mediaError).toBeNull();
      return data.updateCat.cat.profileImage;
    };

    expect(await setImage("image-1")).toEqual({
      id: "image-1",
      url: "/media/image-1",
    });
    expect(await setImage("image-2")).toMatchObject({ id: "image-2" });
    expect([...r2.keys]).toEqual(["image-2"]);
    expect(await setImage(undefined)).toMatchObject({ id: "image-2" });
    expect(await setImage(null)).toBeNull();
    expect([...r2.keys]).toEqual([]);
  });

  it("画像が見つからなくても、プロフィールは保存し、理由を画面と同じ文言で返す", async () => {
    await insertImage("others", { uploadedByUserId: "user-2" });
    const { data } = await execute(UPDATE, {
      id: "cat-1",
      input: { name: "タマ", profileImageId: "others" },
    });
    expect(data.updateCat).toMatchObject({
      cat: { name: "タマ", profileImage: null },
      mediaError: {
        code: "MEDIA_NOT_FOUND",
        message:
          "ねこの情報は保存しましたが、プロフィール画像が見つかりませんでした。もう一度画像を選び直してから保存してください",
      },
    });
  });

  it("避妊・去勢の状況だけを「済」にする", async () => {
    const { data } = await execute(NEUTERED, { id: "cat-1" });
    expect(data.markCatNeutered.cat.neuterStatus).toBe("NEUTERED");
    expect(await findCat("cat-1")).toMatchObject({ name: "たま" });
  });
});

describe("メモリー", () => {
  it("メモリーへ移して戻す。どちらも、もう済んでいれば何もせずに成功する", async () => {
    const memorialize = async (date: string) =>
      (await execute(MEMORIALIZE, { id: "cat-1", date })).data.memorializeCat
        .cat.memorialDate;
    const restore = async () =>
      (await execute(RESTORE, { id: "cat-1" })).data.restoreCatFromMemorial.cat
        .memorialDate;

    expect(await memorialize("2026-12-10")).toBe("2026-12-10");
    expect(await memorialize("2026-12-11")).toBe("2026-12-10");
    expect(await restore()).toBeNull();
    expect(await restore()).toBeNull();
  });

  it("日付のエラーを、画面と同じ文言で返す", async () => {
    await db
      .update(cats)
      .set({ birthDate: "2020-05-01" })
      .where(eq(cats.id, "cat-1"));
    for (const [date, message] of [
      ["2999-01-01", "今日より後の日付は選べません"],
      ["2020-04-30", "生年月日より前の日付は選べません"],
      ["あした", "日付の形式が正しくありません"],
    ]) {
      const { errors } = await execute(MEMORIALIZE, { id: "cat-1", date });
      expect(errors?.[0].extensions.fieldErrors?.memorialDate).toContain(
        message,
      );
    }
  });
});

describe("ねこの削除", () => {
  it("記録と写真ごと削除する。メモリーへ移したねこも削除できる", async () => {
    await insertImage("poop-image", {
      catId: "cat-1",
      recordType: "poop_record",
      recordId: "poop",
    });
    await db.insert(poopRecords).values({
      id: "poop",
      catId: "cat-1",
      occurredAt: new Date("2026-11-01T08:30:00Z"),
      consistency: "normal",
    });

    for (const id of ["cat-1", "memorial"]) {
      expect(await execute(DELETE, { id })).toEqual({
        data: { deleteCat: id },
      });
      expect(await findCat(id)).toBeUndefined();
    }
    expect(await db.select().from(poopRecords)).toEqual([]);
    expect([...r2.keys]).toEqual([]);
  });
});

describe("ねこの認可", () => {
  it("別の家の猫は、存在しない猫と同じ応答になり、何も変わらない", async () => {
    const before = await findCat("other");
    for (const [query, variables] of [
      [UPDATE, { input: { name: "のっとり" } }],
      [NEUTERED, {}],
      [MEMORIALIZE, { date: "2026-12-10" }],
      [RESTORE, {}],
      [DELETE, {}],
    ] as const) {
      const other = await execute(query, { id: "other", ...variables });
      const missing = await execute(query, { id: "missing", ...variables });
      expect(errorCodeOf(other)).toBe("NOT_FOUND");
      expect(other.errors?.[0].message).toBe("ねこが見つかりませんでした");
      expect(other.errors?.[0]).toMatchObject({
        message: missing.errors?.[0].message,
        extensions: missing.errors?.[0].extensions,
      });
    }
    expect(await findCat("other")).toEqual(before);
  });

  it("メモリーへ移した猫のプロフィールは変えられない", async () => {
    for (const [query, variables] of [
      [UPDATE, { input: { name: "シロ" } }],
      [NEUTERED, {}],
    ] as const) {
      const result = await execute(query, { id: "memorial", ...variables });
      expect(errorCodeOf(result)).toBe("FORBIDDEN");
    }
    expect(await findCat("memorial")).toMatchObject({ name: "しろ" });
  });
});

it("一覧のプロフィール画像は、猫の数によらず 1 回で読む", async () => {
  for (const catId of ["cat-1", "memorial"]) {
    await insertImage(`image-${catId}`, {
      catId,
      recordType: "cat_profile",
      recordId: catId,
    });
    await db
      .update(cats)
      .set({ profileMediaAssetId: `image-${catId}` })
      .where(eq(cats.id, catId));
  }
  queries.length = 0;
  const { data } = await execute(`{ cats { id profileImage { id } } }`);

  expect(data.cats).toHaveLength(2);
  for (const cat of data.cats) {
    expect(cat.profileImage.id).toBe(`image-${cat.id}`);
  }
  expect(queries).toHaveLength(2);
});

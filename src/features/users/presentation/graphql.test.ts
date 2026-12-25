// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mediaAssets, type User, users } from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import { executeGraphql } from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { createFakeBucket } from "@/features/media/testing/fakeBucket";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let user: User;
let r2: ReturnType<typeof createFakeBucket>;

beforeEach(async () => {
  ({ db } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  r2 = createFakeBucket();
});

const update = (input: object) =>
  executeGraphql(
    user,
    `mutation ($input: UpdateViewerInput!) {
      updateViewer(input: $input) {
        viewer { id name iconImage { id url } }
        mediaError { code message }
      }
    }`,
    { input },
    { env: { MEDIA_BUCKET: r2.bucket } },
  );

async function insertImage(id: string, uploadedByUserId = "user-1") {
  await db.insert(mediaAssets).values({
    id,
    uploadedByUserId,
    recordType: "pending",
    recordId: id,
    objectKey: id,
    mimeType: "image/webp",
  });
  r2.keys.add(id);
}

describe("updateViewer", () => {
  it("名前だけを変える。前後の空白は、画面と同じく取り除く", async () => {
    const { data } = await update({ name: "  たろう " });
    expect(data.updateViewer).toEqual({
      viewer: { id: "user-1", name: "たろう", iconImage: null },
      mediaError: null,
    });
    const others = await db
      .select()
      .from(users)
      .where(eq(users.name, "たろう"));
    expect(others.map(({ id }) => id)).toEqual(["user-1"]);
  });

  it("名前の誤りは、画面と同じ文言で返す", async () => {
    for (const [name, message] of [
      [" ", "名前を入力してください"],
      [null, "名前を入力してください"],
      ["あ".repeat(51), "名前は50文字以内で入力してください"],
    ]) {
      const { errors } = await update({ name });
      expect(errors?.[0].extensions).toMatchObject({
        code: "BAD_USER_INPUT",
        fieldErrors: { name: [message] },
      });
    }
  });

  it("アイコンを付け替え、null で外す。前の画像は R2 からも消す", async () => {
    await insertImage("image-1");
    await insertImage("image-2");
    const setIcon = async (iconImageId?: string | null) => {
      const { data } = await update({ iconImageId });
      expect(data.updateViewer).toMatchObject({
        viewer: { name: "ユーザー1" },
        mediaError: null,
      });
      return data.updateViewer.viewer.iconImage;
    };

    expect(await setIcon("image-1")).toEqual({
      id: "image-1",
      url: "/media/image-1",
    });
    expect(await setIcon("image-2")).toMatchObject({ id: "image-2" });
    expect([...r2.keys]).toEqual(["image-2"]);
    expect(await setIcon(undefined)).toMatchObject({ id: "image-2" });
    expect(await setIcon(null)).toBeNull();
    expect([...r2.keys]).toEqual([]);
  });

  it("画像が見つからなくても、名前は保存し、理由を画面と同じ文言で返す", async () => {
    await insertImage("others", "user-2");
    const { data } = await update({ name: "たろう", iconImageId: "others" });
    expect(data.updateViewer).toEqual({
      viewer: { id: "user-1", name: "たろう", iconImage: null },
      mediaError: {
        code: "MEDIA_NOT_FOUND",
        message:
          "名前は保存しましたが、アイコン画像が見つかりませんでした。もう一度画像を選び直してから保存してください",
      },
    });
  });
});

// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as upload } from "@/app/api/media/uploads/route";
import { createTestDb, TEST_D1 } from "@/db/testing/testDb";
import { SESSION_COOKIE_NAME } from "@/features/auth/domain/sessionToken";
import { createSession } from "@/features/auth/infrastructure/sessions";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import type { MediaAssetView } from "@/features/media/domain/view";
import { solidPng } from "@/features/media/testing/createPng";
import { GET as getOriginal } from "./[assetId]/route";
import { GET as getThumbnail } from "./[assetId]/thumbnail/route";

/*
 * スマホアプリ（`Authorization: Bearer`）での、写真のアップロードと配信（#966）
 */

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

/** R2 の代わり。キーごとに中身を持つ */
const { bucket, objects } = vi.hoisted(() => {
  const objects = new Map<string, Uint8Array<ArrayBuffer>>();
  return {
    objects,
    bucket: {
      put: async (key: string, value: BodyInit) => {
        objects.set(
          key,
          new Uint8Array(await new Response(value).arrayBuffer()),
        );
      },
      get: async (key: string) => {
        const bytes = objects.get(key);
        return bytes
          ? {
              body: bytes,
              blob: async () => new Blob([bytes]),
              size: bytes.length,
              httpEtag: '"etag"',
            }
          : null;
      },
      delete: async () => {},
    },
  };
});
/** 画像処理の Worker（`canshi-image`）の代わり */
const IMAGE_PROCESSOR = {
  fetch: async () => new Response("サムネイル"),
};
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({
    env: { MEDIA_BUCKET: bucket, IMAGE_PROCESSOR },
  }),
}));
/** 応答を返した後に行う処理 */
const { deferred } = vi.hoisted(() => ({
  deferred: [] as (() => Promise<void>)[],
}));
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => deferred.push(task),
}));

let token: string;
let otherToken: string;

beforeEach(async () => {
  objects.clear();
  deferred.length = 0;
  await insertHouseholds((await createTestDb()).db);
  ({ token } = await createSession("user-1", undefined, TEST_D1));
  ({ token: otherToken } = await createSession("user-2", undefined, TEST_D1));
});

const bearer = (value: string) => ({ Authorization: `Bearer ${value}` });

function uploadPhoto(
  headers: Record<string, string>,
  { width = 8, height = 8 } = {},
) {
  const body = new FormData();
  const image = new Uint8Array(solidPng(width, height, [255, 0, 0, 255]));
  body.set("file", new Blob([image]), "photo.png");
  return upload(
    new Request("https://canshi.test/api/media/uploads", {
      method: "POST",
      headers,
      body,
    }),
  );
}

async function uploadedAsset() {
  const response = await uploadPhoto(bearer(token));
  expect(response.status).toBe(201);
  return ((await response.json()) as { asset: MediaAssetView }).asset;
}

function read(
  handler: typeof getOriginal,
  assetId: string,
  headers: Record<string, string>,
) {
  return handler(new Request("https://canshi.test/media/x", { headers }), {
    params: Promise.resolve({ assetId }),
  });
}

describe("スマホアプリからの写真のアップロードと配信", () => {
  it("Authorization ヘッダーでアップロードし、本体とサムネイルを読める", async () => {
    const { id } = await uploadedAsset();

    const original = await read(getOriginal, id, bearer(token));
    expect(original.status).toBe(200);
    expect(original.headers.get("Content-Type")).toBe("image/png");

    // サムネイルができるまでは、同じ URL で元の写真を返す。できたら切り替わるよう、長くはキャッシュさせない
    const waiting = await read(getThumbnail, id, bearer(token));
    expect(waiting.status).toBe(200);
    expect(waiting.headers.get("Content-Type")).toBe("image/png");
    expect(waiting.headers.get("Cache-Control")).toBe("private, no-cache");

    await deferred[0]();
    const thumbnail = await read(getThumbnail, id, bearer(token));
    expect(thumbnail.status).toBe(200);
    expect(thumbnail.headers.get("Content-Type")).toBe("image/webp");
    expect(thumbnail.headers.get("Cache-Control")).toContain("immutable");
    expect(await thumbnail.text()).toBe("サムネイル");
  });

  it("別の人の写真は 404 にする", async () => {
    const { id } = await uploadedAsset();

    for (const handler of [getOriginal, getThumbnail]) {
      expect((await read(handler, id, bearer(otherToken))).status).toBe(404);
    }
  });

  it("使えないトークンは、Cookie でログインしていても 401 にする", async () => {
    const { id } = await uploadedAsset();
    const headers = {
      ...bearer("unknown"),
      Cookie: `${SESSION_COOKIE_NAME}=${token}`,
    };

    expect((await read(getOriginal, id, headers)).status).toBe(401);
    expect((await uploadPhoto(headers)).status).toBe(401);
  });

  it("ブラウザの Cookie でも、これまでどおり読める", async () => {
    const { id } = await uploadedAsset();

    const response = await read(getOriginal, id, {
      Cookie: `${SESSION_COOKIE_NAME}=${token}`,
    });
    expect(response.status).toBe(200);
  });

  it("1,200 万画素の写真も、縮小した候補なしで受け付ける", async () => {
    const response = await uploadPhoto(bearer(token), {
      width: 4000,
      height: 3000,
    });
    expect(response.status).toBe(201);
  });
});

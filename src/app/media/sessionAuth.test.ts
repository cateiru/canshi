// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as upload } from "@/app/api/media/uploads/route";
import { createTestDb } from "@/db/testing/testDb";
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
          ? { body: bytes, size: bytes.length, httpEtag: '"etag"' }
          : null;
      },
      delete: async () => {},
    },
  };
});
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env: { MEDIA_BUCKET: bucket } }),
}));

let token: string;
let otherToken: string;

beforeEach(async () => {
  objects.clear();
  await insertHouseholds((await createTestDb()).db);
  ({ token } = await createSession("user-1"));
  ({ token: otherToken } = await createSession("user-2"));
});

const bearer = (value: string) => ({ Authorization: `Bearer ${value}` });

function uploadPhoto(
  headers: Record<string, string>,
  { width = 8, height = 8, withThumbnail = false } = {},
) {
  const body = new FormData();
  const image = (w: number, h: number) =>
    new Blob([new Uint8Array(solidPng(w, h, [255, 0, 0, 255]))]);
  body.set("file", image(width, height), "photo.png");
  if (withThumbnail) {
    body.set("thumbnail", image(64, 64), "thumbnail.png");
  }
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

    const thumbnail = await read(getThumbnail, id, bearer(token));
    expect(thumbnail.status).toBe(200);
    expect(thumbnail.headers.get("Content-Type")).toBe("image/webp");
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

  it("400 万画素を超える写真は、縮小した候補がなければ断り、あれば受け付ける", async () => {
    const large = { width: 2001, height: 2000 };

    const rejected = await uploadPhoto(bearer(token), large);
    expect(rejected.status).toBe(400);
    expect(await rejected.json()).toEqual({
      error: expect.stringContaining("大きすぎるため"),
    });

    const accepted = await uploadPhoto(bearer(token), {
      ...large,
      withThumbnail: true,
    });
    expect(accepted.status).toBe(201);
  });
});

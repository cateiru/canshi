// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb, TEST_D1 } from "@/db/testing/testDb";
import type { MediaAssetView } from "@/domain/media/view";
import { createSession } from "@/infrastructure/auth/sessions";
import { sessionCookieNames } from "@/presentation/auth/sessionCookies";
import {
  createTestServer,
  setCookieOf,
  TEST_ORIGIN,
} from "@/server/testing/testServer";
import { insertHouseholds } from "@/testing/graphql/fixtures";
import { solidPng } from "@/testing/media/createPng";
import { defineMediaRoutes } from "./routes";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

/** R2 の代わり。キーごとに中身を持つ */
const objects = new Map<string, Uint8Array<ArrayBuffer>>();
const bucket = {
  put: async (key: string, value: BodyInit) => {
    objects.set(key, new Uint8Array(await new Response(value).arrayBuffer()));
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
};
/** 画像処理の Worker（`canshi-image`）の代わり */
const IMAGE_PROCESSOR = {
  fetch: async () => {
    await processing.promise;
    return new Response("サムネイル");
  },
};
const { session: SESSION_COOKIE_NAME, refresh: REFRESH_COOKIE_NAME } =
  sessionCookieNames(TEST_ORIGIN);

let processing: PromiseWithResolvers<void>;
/** 写真のアップロードの回数の制限 */
const limit = vi.fn(async () => ({ success: true }));
const { request, settle } = createTestServer(defineMediaRoutes, {
  DB: TEST_D1,
  MEDIA_BUCKET: bucket,
  IMAGE_PROCESSOR,
  MEDIA_UPLOAD_RATE_LIMITER: { limit },
});

let token: string;
let otherToken: string;

beforeEach(async () => {
  objects.clear();
  limit.mockClear();
  processing = Promise.withResolvers();
  await insertHouseholds((await createTestDb()).db);
  ({ token } = await createSession("user-1", undefined, TEST_D1));
  ({ token: otherToken } = await createSession("user-2", undefined, TEST_D1));
});

afterEach(async () => {
  processing.resolve();
  await settle();
});

const bearer = (value: string) => ({ Authorization: `Bearer ${value}` });

function uploadPhoto(
  headers: Record<string, string>,
  { width = 8, height = 8 } = {},
) {
  const body = new FormData();
  const image = new Uint8Array(solidPng(width, height, [255, 0, 0, 255]));
  body.set("file", new Blob([image]), "photo.png");
  return request("/api/media/uploads", { method: "POST", headers, body });
}

async function uploadedAsset() {
  const response = await uploadPhoto(bearer(token));
  expect(response.status).toBe(201);
  return ((await response.json()) as { asset: MediaAssetView }).asset;
}

const original = (assetId: string, headers: Record<string, string>) =>
  request(`/media/${assetId}`, { headers });
const thumbnail = (assetId: string, headers: Record<string, string>) =>
  request(`/media/${assetId}/thumbnail`, { headers });

describe("写真のアップロードと配信", () => {
  it("Authorization ヘッダーでアップロードし、本体とサムネイルを読める", async () => {
    const { id } = await uploadedAsset();

    const photo = await original(id, bearer(token));
    expect(photo.status).toBe(200);
    expect(photo.headers.get("Content-Type")).toBe("image/png");
    expect(photo.headers.get("Cache-Control")).toBe(
      "private, max-age=31536000, immutable",
    );

    // サムネイルができるまでは、同じ URL で元の写真を返す。できたら切り替わるよう、長くはキャッシュさせない
    const waiting = await thumbnail(id, bearer(token));
    expect(waiting.status).toBe(200);
    expect(waiting.headers.get("Content-Type")).toBe("image/png");
    expect(waiting.headers.get("Cache-Control")).toBe("private, no-cache");

    processing.resolve();
    await settle();
    const created = await thumbnail(id, bearer(token));
    expect(created.status).toBe(200);
    expect(created.headers.get("Content-Type")).toBe("image/webp");
    expect(created.headers.get("Cache-Control")).toContain("immutable");
    expect(await created.text()).toBe("サムネイル");
  });

  it("別の人の写真は 404 にする", async () => {
    const { id } = await uploadedAsset();

    for (const read of [original, thumbnail]) {
      expect((await read(id, bearer(otherToken))).status).toBe(404);
    }
  });

  it("使えないトークンは、Cookie でログインしていても 401 にし、Cookie には触れない", async () => {
    const { id } = await uploadedAsset();
    const headers = {
      ...bearer("unknown"),
      Cookie: `${SESSION_COOKIE_NAME}=${token}`,
    };

    const response = await original(id, headers);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
    expect(response.headers.getSetCookie()).toEqual([]);
    expect((await uploadPhoto(headers)).status).toBe(401);
  });

  it("使えない Cookie では 401 にする。作り直した後の Cookie を消さないよう、Cookie には触れない", async () => {
    const response = await original("asset-1", {
      Cookie: `${SESSION_COOKIE_NAME}=unknown; ${REFRESH_COOKIE_NAME}=unknown`,
    });

    expect(response.status).toBe(401);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("セッショントークンが切れていれば作り直して写真を返す。新しい Cookie を含む応答は残さない", async () => {
    const { id } = await uploadedAsset();
    const { refreshToken } = await createSession("user-1", undefined, TEST_D1);

    const response = await original(id, {
      Cookie: `${REFRESH_COOKIE_NAME}=${refreshToken}`,
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const next = setCookieOf(response, SESSION_COOKIE_NAME)?.value;
    expect(
      (await original(id, { Cookie: `${SESSION_COOKIE_NAME}=${next}` })).status,
    ).toBe(200);
  });

  it("ブラウザの Cookie でも読める", async () => {
    const { id } = await uploadedAsset();

    const response = await original(id, {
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

  it("ユーザーごとに大きさで重みを付けて数え、しすぎたら保存せずに 429 で断る", async () => {
    await uploadedAsset();
    expect(limit).toHaveBeenCalledWith({
      key: expect.stringContaining("user-1"),
    });

    limit.mockResolvedValue({ success: false });
    processing.resolve();
    await settle();
    objects.clear();
    const response = await uploadPhoto(bearer(token));
    limit.mockResolvedValue({ success: true });

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(((await response.json()) as { error: string }).error).toContain(
      "1 分ほど待ってから",
    );
    expect(objects.size).toBe(0);
  });

  it("ログインしていなければ数えない", async () => {
    expect((await uploadPhoto({})).status).toBe(401);
    expect(limit).not.toHaveBeenCalled();
  });
});

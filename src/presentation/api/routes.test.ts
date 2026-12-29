// @vitest-environment node
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { getIntrospectionQuery } from "graphql";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiAccessLogs,
  apiTokens,
  cats,
  mediaAssets,
  poopRecords,
  users,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { generateApiToken, hashApiToken } from "@/domain/api/apiToken";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { solidPng } from "@/features/media/testing/createPng";
import { createFakeBucket } from "@/features/media/testing/fakeBucket";
import { createFakeRateLimiter } from "@/features/rate-limits/testing/fakeRateLimiter";
import { createTestServer } from "@/server/testing/testServer";
import { defineApiRoutes } from "./routes";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let bucket: ReturnType<typeof createFakeBucket>;

beforeEach(async () => {
  ({ db } = await createTestDb());
  await insertHouseholds(db);
  bucket = createFakeBucket();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** user-1 のトークンを発行する。`canWrite` が null のものは、前の版の API（`/api/v1`）のトークン */
async function issue(
  canWrite: boolean | null = true,
  expiresAt: Date | null = null,
) {
  const token = generateApiToken();
  await db.insert(apiTokens).values({
    userId: "user-1",
    name: "体重計",
    tokenHash: await hashApiToken(token),
    expiresAt,
    canWrite,
  });
  return token;
}

/** API を呼び、応答の後の処理も終わらせる */
async function call(
  path: string,
  init: RequestInit = {},
  env: Partial<Env> = {},
) {
  const { request, settle } = createTestServer(defineApiRoutes, {
    DB: TEST_D1,
    MEDIA_BUCKET: bucket.bucket,
    ...env,
  });
  const response = await request(path, init);
  await settle();
  return response;
}

async function query(
  token: string | null,
  source: string,
  {
    headers,
    env,
    variables,
    operationName,
  }: {
    headers?: Record<string, string>;
    env?: Partial<Env>;
    variables?: object;
    operationName?: string;
  } = {},
) {
  const response = await call(
    "/api/v2/graphql",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: JSON.stringify({ query: source, variables, operationName }),
    },
    env,
  );
  return {
    status: response.status,
    headers: response.headers,
    // biome-ignore lint/suspicious/noExplicitAny: 応答の形はクエリごとに違う
    json: (await response.json()) as any,
  };
}

const accessLogs = () => db.select().from(apiAccessLogs);

describe("API トークンの確認", () => {
  it("トークンが無い・正しくないリクエストは 401 にし、履歴に残さない", async () => {
    for (const token of [null, "canshi_unknown"]) {
      const { status, headers, json } = await query(token, "{ cats { id } }");
      expect(status).toBe(401);
      expect(headers.get("WWW-Authenticate")).toBe("Bearer");
      expect(json.errors[0]).toMatchObject({
        message: expect.stringContaining("API トークン"),
        extensions: { code: "UNAUTHENTICATED" },
      });
    }
    expect(await accessLogs()).toEqual([]);
  });

  it("期限が切れたトークンと、削除したユーザーのトークンは 401 にする", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const token = await issue(true, new Date("2026-11-25T00:00:00Z"));
    vi.setSystemTime(new Date("2026-11-24T23:59:59Z"));
    expect((await query(token, "{ cats { id } }")).status).toBe(200);

    vi.setSystemTime(new Date("2026-11-25T00:00:00Z"));
    const expired = await query(token, "{ cats { id } }");
    expect(expired.status).toBe(401);
    expect(expired.json.errors[0].message).toContain("有効期限が切れています");

    const another = await issue();
    await db.update(users).set({ deletedAt: new Date() });
    expect((await query(another, "{ cats { id } }")).status).toBe(401);
  });

  it("読む・書くの 2 つに分ける前に発行したトークンは、発行し直すよう案内する", async () => {
    const { status, json } = await query(await issue(null), "{ cats { id } }");
    expect(status).toBe(401);
    expect(json.errors[0].message).toContain(
      "新しいトークンを発行してください",
    );
    expect(await accessLogs()).toEqual([]);
  });

  it("ユーザーごとに数え、超えたら 429 にして履歴に残さない", async () => {
    const env = { EXTERNAL_ACCESS_RATE_LIMITER: createFakeRateLimiter(1) };
    const token = await issue();
    expect((await query(token, "{ cats { id } }", { env })).status).toBe(200);

    const limited = await query(token, "{ cats { id } }", { env });
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("60");
    expect(limited.json.errors[0].extensions.code).toBe("RATE_LIMITED");
    expect(await accessLogs()).toHaveLength(1);
  });
});

describe("/api/v2/graphql", () => {
  it("発行したユーザーの家の猫を読め、応答をキャッシュさせない", async () => {
    const { status, headers, json } = await query(
      await issue(false),
      '{ cats { id } cat(id: "cat-1") { weightRecords { totalCount } } }',
    );
    expect(status).toBe(200);
    expect(headers.get("Cache-Control")).toBe("private, no-store");
    expect(json).toEqual({
      data: {
        cats: [{ id: "cat-1" }, { id: "memorial" }],
        cat: { weightRecords: { totalCount: 0 } },
      },
    });
  });

  it("書き込みを許可していないトークンでは、どの mutation も実行せずに断る", async () => {
    const token = await issue(false);
    for (const source of [
      'mutation { updateCat(id: "cat-1", input: { name: "みけ" }) { cat { id } } }',
      // 読み取りと並べて送り、名前で選んでも同じ
      'query A { cats { id } } mutation B { ...F } fragment F on Mutation { updateCat(id: "cat-1", input: { name: "みけ" }) { cat { id } } }',
    ]) {
      const { json } = await query(token, source, {
        operationName: source.startsWith("query") ? "B" : undefined,
      });
      expect(json).toEqual({
        errors: [
          expect.objectContaining({
            message: expect.stringContaining("書き込みが許可されていません"),
            extensions: { code: "FORBIDDEN" },
          }),
        ],
      });
    }
    const [cat] = await db.select().from(cats).where(eq(cats.id, "cat-1"));
    expect(cat.name).toBe("たま");
    // 断ったものも、何をしようとしたかを履歴に残す
    expect((await accessLogs()).map(({ path }) => path)).toEqual([
      "/api/v2/graphql#updateCat",
      "/api/v2/graphql#updateCat",
    ]);
  });

  it("画面だけの項目は、存在しないものとして断る", async () => {
    const { json } = await query(
      await issue(),
      'mutation { deleteAccount(input: { confirmation: "" }) { __typename } }',
    );
    expect(json.errors[0].message).toContain("deleteAccount");
  });

  it("実行した項目の名前を、別名ではなくスキーマの名前で履歴に残す", async () => {
    const token = await issue();
    const headers = {
      "User-Agent": "scale/1.0",
      "CF-Connecting-IP": "203.0.113.1",
    };
    await query(
      token,
      "query { mine: cats { id } ...More } fragment More on Query { ... on Query { viewer { id } } }",
      { headers },
    );
    await query(token, "{ 存在しない }", { headers });

    expect(await accessLogs()).toMatchObject([
      {
        method: "POST",
        path: "/api/v2/graphql#cats,viewer",
        status: 200,
        ipAddress: "203.0.113.1",
        userAgent: "scale/1.0",
      },
      { path: "/api/v2/graphql", status: 200 },
    ]);
  });

  it("フラグメントを重ねて参照しても、数が増えないうちに断る", async () => {
    const depth = 30;
    const fragments = Array.from({ length: depth }, (_, i) =>
      i + 1 < depth
        ? `fragment F${i} on Query { ...F${i + 1} ...F${i + 1} }`
        : `fragment F${i} on Query { cats { id } }`,
    );
    const { json } = await query(
      await issue(),
      `{ ...F0 ...F0 } ${fragments.join(" ")}`,
    );
    expect(json.errors[0].extensions.code).toBe("QUERY_TOO_COMPLEX");
    expect(await accessLogs()).toMatchObject([
      { path: "/api/v2/graphql#cats" },
    ]);
  });

  it("1 回のリクエストで行える書き込みの数を抑える", async () => {
    const token = await issue();
    const create = (count: number) =>
      query(
        token,
        `mutation ($input: CreatePoopRecordInput!) { ${Array.from(
          { length: count },
          (_, i) =>
            `r${i}: createPoopRecord(catId: "cat-1", input: $input) { record { id } }`,
        ).join(" ")} }`,
        {
          variables: {
            input: {
              occurredDate: "2026-12-01",
              occurredTime: "10:00",
              consistency: "NORMAL",
              hasBlood: false,
              hasForeignObject: false,
            },
          },
        },
      );
    const denied = await create(11);
    expect(denied.json.errors[0].extensions.code).toBe("QUERY_TOO_COMPLEX");
    expect(await db.select().from(poopRecords)).toEqual([]);

    expect((await create(10)).json.errors).toBeUndefined();
    expect(await db.select().from(poopRecords)).toHaveLength(10);
  });

  it("POST の JSON だけを受け付ける", async () => {
    const token = await issue();
    const headers = { Authorization: `Bearer ${token}` };
    const get = await call("/api/v2/graphql?query={cats{id}}", { headers });
    expect(get.status).toBe(405);
    expect(get.headers.get("Allow")).toBe("POST");
    const form = await call("/api/v2/graphql", {
      method: "POST",
      headers,
      body: new URLSearchParams({ query: "{ cats { id } }" }),
    });
    expect(form.status).toBe(415);
  });

  it("ブラウザで開くと、API を試す画面を返す", async () => {
    const response = await call("/api/v2/graphql", {
      headers: { Accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/html; charset=utf-8",
    );
    const policy = response.headers.get("Content-Security-Policy") ?? "";
    expect(policy).toContain("frame-ancestors 'none'");
    const html = await response.text();
    // 画面に置いたスクリプトだけを動かし、ほかのサイトからは何も読まない
    const nonce = policy.match(/'nonce-([^']+)'/)?.[1];
    expect(html).toContain(`<script nonce="${nonce}">`);
    expect(`${html}${policy}`).not.toMatch(/https?:\/\//);
  });

  it("スキーマを、イントロスペクションでも、トークンなしのファイルでも読める", async () => {
    const { json } = await query(
      await issue(),
      getIntrospectionQuery({
        directiveIsRepeatable: true,
        experimentalDirectiveDeprecation: true,
        inputValueDeprecation: true,
        oneOf: true,
        schemaDescription: true,
        specifiedByUrl: true,
      }),
    );
    const introspection = await call("/api/v2/schema.json");
    expect(await introspection.json()).toEqual(json);

    const file = await call("/api/v2/schema.graphql");
    expect(file.status).toBe(200);
    expect(await file.text()).toBe(
      readFileSync("schema.external.graphql", "utf8"),
    );
  });
});

describe("/api/v1", () => {
  it("終了したことと、新しい API を伝える", async () => {
    for (const method of ["GET", "POST"]) {
      const response = await call("/api/v1/cats", { method });
      expect(response.status).toBe(410);
      expect(await response.json()).toEqual({
        error: {
          code: "gone",
          message: expect.stringContaining("/api/v2/graphql"),
        },
      });
    }
  });
});

describe("/api/v2/media/uploads", () => {
  function upload(token: string | null, env?: Partial<Env>) {
    const body = new FormData();
    const image = new Uint8Array(solidPng(4, 4, [255, 0, 0, 255]));
    body.set("file", new Blob([image]), "photo.png");
    return call(
      "/api/v2/media/uploads",
      {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body,
      },
      env,
    );
  }

  it("アップロードした写真を、記録に付けられる", async () => {
    const token = await issue();
    const response = await upload(token);
    expect(response.status).toBe(201);
    const { asset } = (await response.json()) as { asset: { id: string } };
    // ファイルの URL は、ログインしていないと開けないため返さない
    expect(asset).toEqual({
      id: expect.any(String),
      mimeType: "image/png",
      sizeBytes: expect.any(Number),
    });

    const { json } = await query(
      token,
      `mutation ($ids: [ID!]) {
        createPoopRecord(catId: "cat-1", input: {
          occurredDate: "2026-12-01", occurredTime: "10:00", consistency: NORMAL
          hasBlood: false, hasForeignObject: false, mediaAssetIds: $ids
        }) { mediaError { message } record { media { id kind } } }
      }`,
      { variables: { ids: [asset.id] } },
    );
    expect(json.data.createPoopRecord).toEqual({
      mediaError: null,
      record: { media: [{ id: asset.id, kind: "IMAGE" }] },
    });
    expect((await accessLogs()).map(({ path }) => path)).toEqual([
      "/api/v2/media/uploads",
      "/api/v2/graphql#createPoopRecord",
    ]);
  });

  it("書き込みを許可していないトークンでは断る", async () => {
    expect((await upload(null)).status).toBe(401);
    expect((await upload(await issue(false))).status).toBe(403);

    expect(await db.select().from(mediaAssets)).toEqual([]);
    expect(await accessLogs()).toMatchObject([
      { path: "/api/v2/media/uploads", status: 403 },
    ]);
  });
});

import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWTVerifyGetKey,
  SignJWT,
} from "jose";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createApp } from "./app";
import type { AuditRecord } from "./audit/auditLog";
import { createMigratedDatabase, toD1 } from "./test/d1";
import { BASE_TIME, seed } from "./test/fixtures";
import { createJpeg } from "./test/jpeg";
import { createFakeBucket } from "./test/r2";

const ORIGIN = "https://admin.canshi.app";
const ISSUER = "https://canshi-test.cloudflareaccess.com";
const AUD = "admin-app-aud";
const PREVIEW_AUD = "preview-worker-aud";
const MESSAGE_ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

let env: Env;
let infoSpy: ReturnType<typeof vi.spyOn>;
let warnSpy: ReturnType<typeof vi.spyOn>;
let privateKey: CryptoKey;
let jwks: JWTVerifyGetKey;

beforeAll(async () => {
  const keyPair = await generateKeyPair("RS256");
  privateKey = keyPair.privateKey;
  jwks = createLocalJWKSet({
    keys: [
      { ...(await exportJWK(keyPair.publicKey)), kid: "k1", alg: "RS256" },
    ],
  });
});

beforeEach(async () => {
  const database = await createMigratedDatabase();
  seed(database);
  env = {
    DB: toD1(database),
    MEDIA_BUCKET: createFakeBucket().bucket,
    ASSETS: {
      fetch: async () => new Response("<!doctype html>"),
    } as unknown as Fetcher,
    ACCESS_TEAM_DOMAIN: "canshi-test.cloudflareaccess.com",
    ACCESS_AUD: `${AUD}, ${PREVIEW_AUD}`,
  };
  infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

function accessJwt(
  claims: Record<string, unknown> = { email: "admin@example.com" },
  audience = AUD,
) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuer(ISSUER)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(privateKey);
}

async function request(
  method: string,
  path: string,
  init: {
    body?: BodyInit;
    json?: unknown;
    origin?: string | null;
    jwt?: string;
  } = {},
) {
  const headers = new Headers();
  if (init.origin !== null) {
    headers.set("Origin", init.origin ?? ORIGIN);
  }
  if (init.jwt) {
    headers.set("Cf-Access-Jwt-Assertion", init.jwt);
  }
  let body = init.body;
  if (init.json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(init.json);
  }
  return createApp({ accessJwks: jwks }).request(
    `${ORIGIN}${path}`,
    { method, headers, body },
    env,
  );
}

/** console に出した監査ログ（info と warn の両方） */
function auditRecords(): AuditRecord[] {
  return [...infoSpy.mock.calls, ...warnSpy.mock.calls]
    .map(([value]) => value as AuditRecord)
    .filter((value) => value?.event === "admin.audit");
}

function onlyAuditRecord(): AuditRecord {
  const records = auditRecords();
  expect(records).toHaveLength(1);
  return records[0];
}

function productForm() {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    name: "まぐろ味 カリカリ",
    manufacturer: "ねこフード",
    kcalPer100g: "380",
    packageAmountG: "500",
    packageUnit: "",
    nutritionType: "complete",
    textureType: "dry",
    lifeStages: "adult",
    targetBreed: "",
  })) {
    form.append(key, value);
  }
  return form;
}

async function createProduct() {
  const response = await request("POST", "/api/food-products", {
    body: productForm(),
  });
  expect(response.status).toBe(201);
  const { id } = (await response.json()) as { id: string };
  infoSpy.mockClear();
  return id;
}

describe("監査ログ", () => {
  it("書き込みの操作ごとに、操作した人・種類・対象・内容・日時・結果を 1 件ずつ出す", async () => {
    const before = Date.now();
    const response = await request("POST", "/api/users/user-3/role", {
      json: { role: "admin" },
      jwt: await accessJwt(),
    });
    expect(response.status).toBe(200);

    const record = onlyAuditRecord();
    expect(record).toEqual({
      event: "admin.audit",
      at: expect.any(String),
      action: "user.role.update",
      actor: "admin@example.com",
      target: { userId: "user-3" },
      details: { role: "admin" },
      method: "POST",
      path: "/api/users/user-3/role",
      status: 200,
    });
    expect(Date.parse(record.at)).toBeGreaterThanOrEqual(before - 1000);
    expect(Date.parse(record.at)).toBeLessThanOrEqual(Date.now());
    // 成功した操作は INFO
    expect(infoSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("読み取り（GET）は出さない", async () => {
    expect((await request("GET", "/api/users")).status).toBe(200);
    expect((await request("GET", "/api/users/user-1")).status).toBe(200);
    expect(auditRecords()).toEqual([]);
  });

  it("断った操作は WARN にし、試した内容も残す", async () => {
    const response = await request("POST", "/api/users/user-3/role", {
      json: { role: `owner${"x".repeat(100)}` },
    });
    expect(response.status).toBe(400);
    const record = onlyAuditRecord();
    expect(record).toMatchObject({
      action: "user.role.update",
      target: { userId: "user-3" },
      status: 400,
    });
    // 入力された文字列は長さを切り詰める
    expect(record.details.role).toHaveLength(50);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(infoSpy).not.toHaveBeenCalled();
  });

  it("ほかのサイトからの送信・Origin のない送信・存在しない API への送信も、操作の種類なしで残す", async () => {
    await request("DELETE", "/api/users/user-1/sessions", {
      origin: "https://evil.example.com",
    });
    await request("DELETE", "/api/users/user-1/sessions", { origin: null });
    await request("POST", "/api/missing");
    expect(
      auditRecords().map(({ action, path, status }) => ({
        action,
        path,
        status,
      })),
    ).toEqual([
      { action: null, path: "/api/users/user-1/sessions", status: 403 },
      { action: null, path: "/api/users/user-1/sessions", status: 403 },
      { action: null, path: "/api/missing", status: 404 },
    ]);
  });

  it("処理の途中で例外が起きて 500 になった操作も残す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    env.DB = {
      prepare() {
        throw new Error("D1 is unavailable");
      },
      batch() {
        throw new Error("D1 is unavailable");
      },
    } as unknown as D1Database;
    const response = await request("DELETE", "/api/users/user-1/sessions");
    expect(response.status).toBe(500);
    expect(onlyAuditRecord()).toMatchObject({
      action: "user.sessions.delete",
      target: { userId: "user-1" },
      status: 500,
    });
  });

  describe("操作した人", () => {
    it("プレビューの Access の JWT でも読む", async () => {
      await request("DELETE", "/api/users/user-1/sessions", {
        jwt: await accessJwt({ email: "preview@example.com" }, PREVIEW_AUD),
      });
      expect(onlyAuditRecord().actor).toBe("preview@example.com");
    });

    it("サービストークンで認証したときは、サービストークンの Client ID を残す", async () => {
      await request("DELETE", "/api/users/user-1/sessions", {
        jwt: await accessJwt({ common_name: "service-token.access" }),
      });
      expect(onlyAuditRecord()).toMatchObject({
        actor: null,
        actorServiceToken: "service-token.access",
      });
      expect(onlyAuditRecord()).not.toHaveProperty("actorError");
    });

    it("JWT がなければ、操作した人を null にして理由を残す（操作は断らない）", async () => {
      const response = await request("DELETE", "/api/users/user-1/sessions");
      expect(response.status).toBe(200);
      expect(onlyAuditRecord()).toMatchObject({
        actor: null,
        actorError: "missing",
      });
    });

    it("ほかの Access のアプリケーション向けの JWT は、操作した人として扱わない", async () => {
      await request("DELETE", "/api/users/user-1/sessions", {
        jwt: await accessJwt({ email: "family@example.com" }, "main-app-aud"),
      });
      expect(onlyAuditRecord()).toMatchObject({
        actor: null,
        actorError: "invalid:ERR_JWT_CLAIM_VALIDATION_FAILED",
      });
    });

    it("Access の設定がなければ、not-configured を残す", async () => {
      env.ACCESS_AUD = undefined;
      await request("DELETE", "/api/users/user-1/sessions", {
        jwt: await accessJwt(),
      });
      expect(onlyAuditRecord()).toMatchObject({
        actor: null,
        actorError: "not-configured",
      });
    });
  });

  describe("操作ごとの対象と内容", () => {
    it("すべての端末からのログアウトは、削除したセッションの数を残す", async () => {
      await request("DELETE", "/api/users/user-1/sessions");
      expect(onlyAuditRecord()).toMatchObject({
        action: "user.sessions.delete",
        target: { userId: "user-1" },
        details: { deletedSessions: 3 },
        status: 200,
      });
    });

    it("家のメンバーの追加・削除は、家とユーザーを残す", async () => {
      await request("POST", "/api/households/household-2/members", {
        json: { userId: "user-3" },
      });
      await request("DELETE", "/api/households/household-1/members/user-2");
      expect(
        auditRecords().map(({ action, target, status }) => ({
          action,
          target,
          status,
        })),
      ).toEqual([
        {
          action: "household.member.add",
          target: { householdId: "household-2", userId: "user-3" },
          status: 200,
        },
        {
          action: "household.member.remove",
          target: { householdId: "household-1", userId: "user-2" },
          status: 200,
        },
      ]);
    });

    it("共通のごはん商品の登録は、登録した商品の ID と画像の有無を残し、入力した内容は残さない", async () => {
      const form = productForm();
      form.append("image", new File([createJpeg(800, 800)], "photo.jpg"));
      const response = await request("POST", "/api/food-products", {
        body: form,
      });
      expect(response.status).toBe(201);
      const { id } = (await response.json()) as { id: string };
      const record = onlyAuditRecord();
      expect(record).toMatchObject({
        action: "catalog_food_product.create",
        target: { productId: id },
        details: { image: "added" },
        status: 201,
      });
      expect(JSON.stringify(record)).not.toContain("まぐろ");
    });

    it("入力に誤りがあって登録しなかったときは、商品の ID なしで残す", async () => {
      const form = productForm();
      form.set("name", "");
      await request("POST", "/api/food-products", { body: form });
      expect(onlyAuditRecord()).toMatchObject({
        action: "catalog_food_product.create",
        target: {},
        status: 400,
      });
    });

    it("共通のごはん商品の編集・削除は、商品の ID と画像の扱いを残す", async () => {
      const productId = await createProduct();
      const form = productForm();
      form.append("removeImage", "1");
      await request("PUT", `/api/food-products/${productId}`, { body: form });
      await request("DELETE", `/api/food-products/${productId}`);
      await request("DELETE", `/api/food-products/${productId}`);
      expect(
        auditRecords().map(({ action, target, details, status }) => ({
          action,
          target,
          details,
          status,
        })),
      ).toEqual([
        {
          action: "catalog_food_product.update",
          target: { productId },
          details: { image: "removed" },
          status: 200,
        },
        {
          action: "catalog_food_product.delete",
          target: { productId },
          details: {},
          status: 200,
        },
        {
          action: "catalog_food_product.delete",
          target: { productId },
          details: {},
          status: 404,
        },
      ]);
    });

    it("お問い合わせへの返信は、メッセージの ID と結果を残し、本文は残さない", async () => {
      await env.DB.prepare(
        `INSERT INTO inquiries (id, user_id, last_message_sender, last_message_at, created_at)
        VALUES ('inquiry-1', 'user-3', 'user', ?1, ?1)`,
      )
        .bind(BASE_TIME)
        .run();
      await env.DB.prepare(
        `INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at)
        VALUES ('message-0', 'inquiry-1', 'user', 'グラフが表示されません', ?1)`,
      )
        .bind(BASE_TIME)
        .run();
      const reply = { messageId: MESSAGE_ID, body: "確認しました" };
      await request("POST", "/api/inquiries/inquiry-1/replies", {
        json: reply,
      });
      await request("POST", "/api/inquiries/inquiry-1/replies", {
        json: reply,
      });
      const records = auditRecords();
      expect(
        records.map(({ action, target, details, status }) => ({
          action,
          target,
          details,
          status,
        })),
      ).toEqual([
        {
          action: "inquiry.reply",
          target: { inquiryId: "inquiry-1" },
          details: { messageId: MESSAGE_ID, result: "replied" },
          status: 201,
        },
        {
          action: "inquiry.reply",
          target: { inquiryId: "inquiry-1" },
          details: { messageId: MESSAGE_ID, result: "already-replied" },
          status: 200,
        },
      ]);
      expect(JSON.stringify(records)).not.toContain("確認しました");
    });

    it("お問い合わせを終える操作は、状態と結果（ほかの操作で先に終えられていたかも）を残す", async () => {
      await env.DB.prepare(
        `INSERT INTO inquiries (id, user_id, last_message_sender, last_message_at, created_at)
        VALUES ('inquiry-1', 'user-3', 'user', ?1, ?1)`,
      )
        .bind(BASE_TIME)
        .run();
      for (const status of ["resolved", "resolved", "closed"]) {
        await request("POST", "/api/inquiries/inquiry-1/close", {
          json: { status },
        });
      }
      await request("POST", "/api/inquiries/inquiry-1/close", {
        json: { status: "open" },
      });

      expect(
        auditRecords().map(({ action, target, details, status }) => ({
          action,
          target,
          details,
          status,
        })),
      ).toEqual([
        {
          action: "inquiry.close",
          target: { inquiryId: "inquiry-1" },
          details: { status: "resolved", result: "closed" },
          status: 200,
        },
        {
          action: "inquiry.close",
          target: { inquiryId: "inquiry-1" },
          details: { status: "resolved", result: "already-closed" },
          status: 200,
        },
        {
          action: "inquiry.close",
          target: { inquiryId: "inquiry-1" },
          details: { status: "closed", result: "conflict" },
          status: 409,
        },
        {
          action: "inquiry.close",
          target: { inquiryId: "inquiry-1" },
          details: {},
          status: 400,
        },
      ]);
    });

    it("お知らせの送信は、お知らせの ID と送る方法・結果を残し、タイトル・本文は残さない", async () => {
      const announcement = {
        id: MESSAGE_ID,
        title: "メンテナンスのお知らせ",
        body: "メンテナンスを行います。",
        sendsPush: true,
        sendsEmail: false,
      };
      for (const json of [
        announcement,
        announcement,
        { ...announcement, body: "別の本文" },
        { ...announcement, title: "" },
      ]) {
        await request("POST", "/api/announcements", { json });
      }
      const records = auditRecords();
      const sent = {
        action: "announcement.send",
        target: { announcementId: MESSAGE_ID },
      };
      const channels = { sendsPush: true, sendsEmail: false };
      expect(
        records.map(({ action, target, details, status }) => ({
          action,
          target,
          details,
          status,
        })),
      ).toEqual([
        { ...sent, details: { ...channels, result: "sent" }, status: 201 },
        {
          ...sent,
          details: { ...channels, result: "already-sent" },
          status: 200,
        },
        { ...sent, details: { ...channels, result: "conflict" }, status: 409 },
        { action: "announcement.send", target: {}, details: {}, status: 400 },
      ]);
      expect(JSON.stringify(records)).not.toContain("メンテナンス");
    });
  });
});

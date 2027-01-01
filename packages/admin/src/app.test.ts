import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  inquiryRepliedDedupeKey as mainInquiryRepliedDedupeKey,
  inquiryRepliedNotificationMessage as mainInquiryRepliedNotificationMessage,
} from "../../../src/domain/inquiries/inquiryNotification";
import type {
  AnnouncementResponse,
  AnnouncementsResponse,
  CatalogFoodProductJson,
  CatalogFoodProductsResponse,
  HouseholdDetailResponse,
  HouseholdsResponse,
  InquiriesResponse,
  InquiryDetailResponse,
  McpProvidersResponse,
  UserDetailResponse,
  UsersResponse,
} from "./api/types";
import { createApp } from "./app";
import { createMigratedDatabase, toD1 } from "./test/d1";
import { BASE_TIME, seed } from "./test/fixtures";
import { createJpeg } from "./test/jpeg";
import { createFakeBucket } from "./test/r2";

let env: Env;
let bucket: ReturnType<typeof createFakeBucket>;
/** 静的アセット（ビルドした SPA）に渡されたリクエストのパス */
let assetRequests: string[];

beforeEach(async () => {
  // 書き込みの API は監査ログを console に出す（中身は app.audit.test.ts で確かめる）
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const database = await createMigratedDatabase();
  seed(database);
  bucket = createFakeBucket();
  assetRequests = [];
  env = {
    DB: toD1(database),
    MEDIA_BUCKET: bucket.bucket,
    ASSETS: {
      fetch: async (input: RequestInfo | URL) => {
        assetRequests.push(
          new URL(String(input instanceof Request ? input.url : input))
            .pathname,
        );
        return new Response('<!doctype html><div id="root"></div>', {
          headers: { "Content-Type": "text/html" },
        });
      },
    } as unknown as Fetcher,
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});

const ORIGIN = "https://admin.canshi.app";
const EVIL_ORIGIN = "https://evil.example.com";

function request(path: string, init: RequestInit = {}) {
  return createApp().request(`${ORIGIN}${path}`, init, env);
}

async function getJson<T>(path: string): Promise<T> {
  const response = await request(path);
  expect(response.status).toBe(200);
  return (await response.json()) as T;
}

/** 管理画面からの書き込み（ブラウザは GET・HEAD 以外の送信に Origin を付ける） */
function send(
  method: "POST" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
  origin = ORIGIN,
) {
  return request(path, {
    method,
    headers: {
      Origin: origin,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function countSessions(userId: string) {
  const { results } = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM login_sessions WHERE user_id = ?1",
  )
    .bind(userId)
    .all<{ count: number }>();
  return results[0].count;
}

describe("画面（静的アセット）", () => {
  it("API 以外のパスは静的アセット（SPA）に渡し、セキュリティのヘッダーを付ける", async () => {
    const response = await request("/users");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('<div id="root">');
    expect(assetRequests).toEqual(["/users"]);
    expect(response.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("存在しない API は静的アセットに渡さず 404 にする", async () => {
    const response = await request("/api/missing");
    expect(response.status).toBe(404);
    expect(assetRequests).toEqual([]);
  });
});

describe("一覧の API", () => {
  it("概要に件数と、家に未所属の猫の数を返す", async () => {
    const response = await request("/api/overview");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      userCount: 3,
      householdCount: 2,
      catCount: expect.any(Number),
      unassignedCatCount: 1,
    });
  });

  it("ユーザー一覧に、権限・所属する家・有効なセッションを返し、トークンは返さない", async () => {
    const response = await request("/api/users");
    const text = await response.text();
    // セッションのトークン（ハッシュ）は返さない
    expect(text).not.toContain("hash-active-1");
    const { users } = JSON.parse(text) as UsersResponse;
    expect(users.map((user) => user.name)).toContain("たろう");
    // 利用者の入力した名前はそのまま返し、画面（React）がエスケープして表示する
    expect(users.map((user) => user.name)).toContain(
      "<script>alert(1)</script>",
    );
    const taro = users.find((user) => user.id === "user-1");
    expect(taro).toMatchObject({
      role: "admin",
      households: expect.arrayContaining([
        expect.objectContaining({ householdName: "わが家", role: "owner" }),
      ]),
    });
    // 日時は ISO 8601 の文字列にする
    expect(taro?.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("家の一覧に、メンバーと猫の数を返す", async () => {
    const { households } = await getJson<HouseholdsResponse>("/api/households");
    const home = households.find((household) => household.id === "household-1");
    expect(home).toMatchObject({
      name: "わが家",
      members: [
        { userId: "user-1", userName: "たろう", role: "owner" },
        { userId: "user-2", role: "member" },
      ],
    });
  });
});

describe("AIとの接続の API", () => {
  it("プロバイダーごとの接続の件数を返し、grant・クライアントの ID とユーザーは返さない", async () => {
    await env.DB.prepare(
      "INSERT INTO oauth_kv_entries (key, value) VALUES (?1, ?2), (?3, ?4)",
    )
      .bind(
        "client:secret-client-id",
        JSON.stringify({
          clientId: "secret-client-id",
          clientName: "Agent",
          clientSecret: "secret-client-secret",
          redirectUris: ["https://agent.example.com/callback"],
        }),
        "grant:user-1:secret-grant-id",
        JSON.stringify({
          id: "secret-grant-id",
          clientId: "secret-client-id",
          userId: "user-1",
          scope: [],
          metadata: {},
          encryptedProps: "secret-props",
          createdAt: 1_790_812_800,
          redirectUri: "https://agent.example.com/callback",
        }),
      )
      .run();

    const response = await request("/api/ai-connections");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const text = await response.text();
    expect(text).not.toMatch(/secret|user-1/);
    const { providers } = JSON.parse(text) as McpProvidersResponse;
    expect(providers.map((provider) => provider.app)).toEqual([
      "openai",
      "claude",
      "meta",
      "gemini",
      "perplexity",
      null,
    ]);
    expect(providers.at(-1)).toEqual({
      app: null,
      redirectHost: "agent.example.com",
      connectionCount: 1,
      clientNames: ["Agent"],
    });
  });
});

describe("詳細の API", () => {
  it("ユーザーの詳細に、所属する家と通知の購読を返し、トークン・購読の送り先と鍵は返さない", async () => {
    const response = await request("/api/users/user-1");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const text = await response.text();
    for (const secret of [
      "hash-active-1",
      "secret-endpoint",
      "secret-p256dh",
      "secret-auth",
    ]) {
      expect(text).not.toContain(secret);
    }
    const { user } = JSON.parse(text) as UserDetailResponse;
    expect(user).toMatchObject({
      name: "たろう",
      households: [
        { householdName: "わが家", role: "owner" },
        { householdName: "実家", role: "owner" },
      ],
      pushSubscriptions: [{ deviceName: "iPhone・Safari", failureCount: 2 }],
    });
    // テスト用データのセッションは実行時の日時では期限切れのため返さない
    expect(user.sessions).toEqual([]);
    expect(user.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("家の詳細に、メンバー・猫・招待と、追加の候補のユーザーを返し、招待のトークンは返さない", async () => {
    const response = await request("/api/households/household-1");
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain("invitation-hash");
    const { household, users } = JSON.parse(text) as HouseholdDetailResponse;
    expect(household).toMatchObject({
      name: "わが家",
      members: [
        { userId: "user-1", role: "owner" },
        { userId: "user-2", role: "member" },
      ],
      cats: [{ name: "みけ" }, { name: "くろ" }],
    });
    // 実行時の日時では、使われていない招待はどれも期限切れ
    expect(
      household.invitations.map((invitation) => invitation.status),
    ).toEqual(["expired", "accepted", "expired"]);
    expect(users).toEqual([
      { id: "user-1", name: "たろう" },
      { id: "user-2", name: "<script>alert(1)</script>" },
      { id: "user-3", name: "はなこ" },
    ]);
  });

  it("存在しないユーザー・家は 404 にする", async () => {
    for (const path of ["/api/users/missing", "/api/households/missing"]) {
      const response = await request(path);
      expect(response.status).toBe(404);
      expect(assetRequests).toEqual([]);
    }
  });
});

describe("すべての端末からログアウトさせる", () => {
  beforeEach(async () => {
    // API は実行時の日時で有効なセッションを数えるため、テスト用データ（2026-10-01 基準）の
    // セッションとは別に、期限が十分先のセッションを user-1 に作る
    const expiresAt = Math.floor(Date.now() / 1000) + 86_400;
    await env.DB.prepare(
      "INSERT INTO login_sessions (id, user_id, session_token_hash, session_expires_at, refresh_token_hash, refresh_expires_at, refreshed_at) VALUES ('session-current', 'user-1', 'hash-current', ?1, 'refresh-current', ?1, ?1)",
    )
      .bind(expiresAt)
      .run();
  });

  it("有効なセッションの数を返す", async () => {
    const { users } = await getJson<UsersResponse>("/api/users");
    const counts = Object.fromEntries(
      users.map((user) => [user.id, user.activeSessionCount]),
    );
    // 期限切れのセッションしかないユーザー・セッションが無いユーザーは 0
    expect(counts).toEqual({ "user-1": 1, "user-2": 0, "user-3": 0 });
  });

  it("ユーザーの詳細に有効なセッションを返す", async () => {
    const { user } = await getJson<UserDetailResponse>("/api/users/user-1");
    expect(user.sessions).toEqual([
      {
        id: expect.any(String),
        deviceName: "不明な端末",
        createdAt: expect.any(String),
        expiresAt: expect.any(String),
      },
    ]);
  });

  it("ユーザーのセッションをすべて削除する", async () => {
    const response = await send("DELETE", "/api/users/user-1/sessions");
    expect(response.status).toBe(200);
    expect(await countSessions("user-1")).toBe(0);
    // ほかのユーザーのセッションは残る
    expect(await countSessions("user-3")).toBe(1);
  });

  it("ほかのオリジンからの送信は拒否し、セッションを削除しない", async () => {
    const response = await send(
      "DELETE",
      "/api/users/user-1/sessions",
      undefined,
      EVIL_ORIGIN,
    );
    expect(response.status).toBe(403);
    expect(await countSessions("user-1")).toBe(4);
  });

  it("Origin のない送信も拒否する", async () => {
    const response = await request("/api/users/user-1/sessions", {
      method: "DELETE",
    });
    expect(response.status).toBe(403);
    expect(await countSessions("user-1")).toBe(4);
  });
});

async function userRole(userId: string) {
  const { results } = await env.DB.prepare(
    "SELECT role FROM users WHERE id = ?1",
  )
    .bind(userId)
    .all<{ role: string }>();
  return results[0].role;
}

describe("ユーザーの権限の変更", () => {
  it("権限を変える", async () => {
    const response = await send("POST", "/api/users/user-3/role", {
      role: "admin",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(await userRole("user-3")).toBe("admin");
  });

  it("選べない権限には変えず、失敗を返す", async () => {
    const response = await send("POST", "/api/users/user-3/role", {
      role: "owner",
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ ok: false });
    expect(await userRole("user-3")).toBe("member");
  });

  it("本文が JSON でなければ変えない", async () => {
    const response = await request("/api/users/user-3/role", {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "role=admin",
    });
    expect(response.status).toBe(400);
    expect(await userRole("user-3")).toBe("member");
  });

  it("ほかのオリジンからの送信は拒否し、権限を変えない", async () => {
    const response = await send(
      "POST",
      "/api/users/user-3/role",
      { role: "admin" },
      EVIL_ORIGIN,
    );
    expect(response.status).toBe(403);
    expect(await userRole("user-3")).toBe("member");
  });
});

async function householdRoles(householdId: string) {
  const { results } = await env.DB.prepare(
    "SELECT user_id, role FROM household_members WHERE household_id = ?1 ORDER BY user_id",
  )
    .bind(householdId)
    .all<{ user_id: string; role: string }>();
  return results.map((row) => `${row.user_id}:${row.role}`);
}

describe("家のメンバーの追加・削除", () => {
  it("ユーザーをメンバーとして追加する", async () => {
    const response = await send("POST", "/api/households/household-2/members", {
      userId: "user-3",
    });
    expect(response.status).toBe(200);
    expect(await householdRoles("household-2")).toEqual([
      "user-1:owner",
      "user-3:member",
    ]);
  });

  it("すでにメンバーのユーザーは追加せず、失敗を返す", async () => {
    const response = await send("POST", "/api/households/household-1/members", {
      userId: "user-1",
    });
    expect(response.status).toBe(400);
    expect(await householdRoles("household-1")).toEqual([
      "user-1:owner",
      "user-2:member",
    ]);
  });

  it("オーナー以外のメンバーを家から外す", async () => {
    const response = await send(
      "DELETE",
      "/api/households/household-1/members/user-2",
    );
    expect(response.status).toBe(200);
    expect(await householdRoles("household-1")).toEqual(["user-1:owner"]);
  });

  it("オーナーは外さず、失敗を返す", async () => {
    const response = await send(
      "DELETE",
      "/api/households/household-1/members/user-1",
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: expect.stringContaining("オーナーは外せない"),
    });
    expect(await householdRoles("household-1")).toEqual([
      "user-1:owner",
      "user-2:member",
    ]);
  });

  it("ほかのオリジンからの送信は拒否し、メンバーを変えない", async () => {
    const added = await send(
      "POST",
      "/api/households/household-2/members",
      { userId: "user-3" },
      EVIL_ORIGIN,
    );
    expect(added.status).toBe(403);
    const removed = await send(
      "DELETE",
      "/api/households/household-1/members/user-2",
      undefined,
      EVIL_ORIGIN,
    );
    expect(removed.status).toBe(403);
    expect(await householdRoles("household-1")).toEqual([
      "user-1:owner",
      "user-2:member",
    ]);
    expect(await householdRoles("household-2")).toEqual(["user-1:owner"]);
  });
});

describe("共通のごはん商品", () => {
  // ブラウザで切り抜いた形の JPEG（一辺 800px 以下の正方形・メタデータなし）
  const JPEG_BYTES = createJpeg(800, 800);

  function productForm(values: Record<string, string | string[]> = {}) {
    const form = new FormData();
    const fields: Record<string, string | string[]> = {
      name: "まぐろ味 カリカリ",
      manufacturer: "ねこフード",
      kcalPer100g: "380",
      packageAmountG: "500",
      packageUnit: "",
      nutritionType: "complete",
      textureType: "dry",
      lifeStages: ["senior", "adult"],
      targetBreed: "",
      ...values,
    };
    for (const [key, value] of Object.entries(fields)) {
      for (const item of Array.isArray(value) ? value : [value]) {
        form.append(key, item);
      }
    }
    return form;
  }

  function sendMultipart(
    method: "POST" | "PUT",
    path: string,
    body: FormData,
    origin = ORIGIN,
  ) {
    return request(`/api${path}`, {
      method,
      headers: { Origin: origin },
      body,
    });
  }

  async function getProduct(id: string) {
    const { product } = await getJson<{ product: CatalogFoodProductJson }>(
      `/api/food-products/${id}`,
    );
    return product;
  }

  async function listProducts() {
    const { results } = await env.DB.prepare(
      "SELECT * FROM catalog_food_products ORDER BY name",
    ).all<Record<string, unknown>>();
    return results;
  }

  async function listImages() {
    const { results } = await env.DB.prepare(
      "SELECT * FROM media_assets WHERE record_type = 'catalog_food_product'",
    ).all<Record<string, unknown>>();
    return results;
  }

  /** 画像付きで登録し、商品の ID を返す */
  async function createWithImage() {
    const form = productForm();
    form.append("image", new File([JPEG_BYTES], "photo.jpg"));
    const response = await sendMultipart("POST", "/food-products", form);
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: string };
    return id;
  }

  it("量の単位に ml を指定して登録し、一覧で返す", async () => {
    const response = await sendMultipart(
      "POST",
      "/food-products",
      productForm({
        amountUnit: "ml",
        kcalPer100g: "60",
        packageAmountG: "200",
      }),
    );
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: string };

    expect(await listProducts()).toEqual([
      expect.objectContaining({ id, amount_unit: "ml", package_amount_g: 200 }),
    ]);
    const { products } =
      await getJson<CatalogFoodProductsResponse>("/api/food-products");
    expect(products).toEqual([
      expect.objectContaining({
        id,
        amountUnit: "ml",
        kcalPer100g: 60,
        packageSizes: [{ amountG: 200, unit: null }],
      }),
    ]);
  });

  it("商品がなければ空の一覧を返す", async () => {
    expect(
      await getJson<CatalogFoodProductsResponse>("/api/food-products"),
    ).toEqual({ products: [] });
  });

  it("画像付きで登録し、一覧で返す", async () => {
    const id = await createWithImage();

    expect(await listProducts()).toEqual([
      expect.objectContaining({
        id,
        name: "まぐろ味 カリカリ",
        manufacturer: "ねこフード",
        // 単位を指定しなければ g にする
        amount_unit: "g",
        kcal_per_100g: 380,
        package_amount_g: 500,
        package_unit: null,
        nutrition_type: "complete",
        texture_type: "dry",
        // 選んだ順ではなく決まった順で保存する
        life_stages: '["adult","senior"]',
        target_breed: null,
        package_sizes: '[{"amountG":500,"unit":null}]',
      }),
    ]);
    const [image] = await listImages();
    expect(image).toMatchObject({
      record_id: id,
      cat_id: null,
      uploaded_by_user_id: null,
      thumbnail_object_key: null,
      mime_type: "image/jpeg",
      size_bytes: JPEG_BYTES.length,
    });
    expect(image.object_key).toBe(`catalog_food_product/${id}/${image.id}`);
    expect(bucket.objects.get(image.object_key as string)?.body).toEqual(
      JPEG_BYTES,
    );

    const { products } =
      await getJson<CatalogFoodProductsResponse>("/api/food-products");
    expect(products).toEqual([
      expect.objectContaining({
        id,
        name: "まぐろ味 カリカリ",
        lifeStages: ["adult", "senior"],
        imageAssetId: image.id,
        addedCount: 0,
      }),
    ]);

    const imageResponse = await request(`/api/food-products/${id}/image`);
    expect(imageResponse.status).toBe(200);
    expect(imageResponse.headers.get("Content-Type")).toBe("image/jpeg");
    expect(new Uint8Array(await imageResponse.arrayBuffer())).toEqual(
      JPEG_BYTES,
    );
  });

  it("内容量の候補を並べた順に登録し、先頭の候補を元の内容量の列にも書く", async () => {
    const response = await sendMultipart(
      "POST",
      "/food-products",
      productForm({
        // 空の行は捨て、単位の先頭の「1」は取り除く
        packageAmountG: ["70", "", "12.3", "1500"],
        packageUnit: ["", "", "1本", ""],
      }),
    );
    expect(response.status).toBe(201);
    const [product] = await listProducts();
    expect(product).toMatchObject({
      package_amount_g: 70,
      package_unit: null,
      package_sizes:
        '[{"amountG":70,"unit":null},{"amountG":12.3,"unit":"本"},{"amountG":1500,"unit":null}]',
    });

    expect((await getProduct(product.id as string)).packageSizes).toEqual([
      { amountG: 70, unit: null },
      { amountG: 12.3, unit: "本" },
      { amountG: 1500, unit: null },
    ]);
  });

  it("検索キーワードを登録し、返す", async () => {
    const response = await sendMultipart(
      "POST",
      "/food-products",
      productForm({ searchKeywords: "ちゅーる\nちゃおちゅーる" }),
    );
    expect(response.status).toBe(201);
    const [product] = await listProducts();
    expect(product.search_keywords).toBe('["ちゅーる","ちゃおちゅーる"]');
    expect((await getProduct(product.id as string)).searchKeywords).toEqual([
      "ちゅーる",
      "ちゃおちゅーる",
    ]);

    // 空にすると未設定に戻す
    const cleared = await sendMultipart(
      "PUT",
      `/food-products/${product.id}`,
      productForm({ searchKeywords: "" }),
    );
    expect(cleared.status).toBe(200);
    expect((await listProducts())[0].search_keywords).toBe("[]");
  });

  it("候補を追加する前に登録された商品は、元の内容量を候補として表示する", async () => {
    await env.DB.prepare(
      `INSERT INTO catalog_food_products
        (id, name, kcal_per_100g, package_amount_g, package_unit, nutrition_type, texture_type)
      VALUES ('legacy', 'むかしの商品', 380, 40, '袋', 'complete', 'wet')`,
    ).run();
    expect((await getProduct("legacy")).packageSizes).toEqual([
      { amountG: 40, unit: "袋" },
    ]);
  });

  it("古い管理画面が元の内容量の列だけを更新していたら、その値を先頭の候補として表示する", async () => {
    await env.DB.prepare(
      `INSERT INTO catalog_food_products
        (id, name, kcal_per_100g, package_amount_g, package_unit, nutrition_type, texture_type, package_sizes)
      VALUES ('edited', '古い管理画面で編集した商品', 380, 50, NULL, 'complete', 'wet',
        '[{"amountG":40,"unit":"袋"},{"amountG":160,"unit":null}]')`,
    ).run();
    const amounts = (await getProduct("edited")).packageSizes.map(
      (size) => size.amountG,
    );
    expect(amounts[0]).toBe(50);
    expect(amounts).not.toContain(40);
    expect(amounts).toContain(160);
  });

  it("内容量の候補が空・誤り・重複のときは登録しない", async () => {
    const cases = [
      [
        { packageAmountG: "", packageUnit: "" },
        "内容量は0より大きい値を入力してください",
      ],
      [
        { packageAmountG: ["70", "abc"], packageUnit: ["", ""] },
        "内容量は0より大きい値を入力してください",
      ],
      [
        { packageAmountG: ["70", "70"], packageUnit: ["袋", "1袋"] },
        "同じ内容量がすでにあります",
      ],
      [
        {
          packageAmountG: Array.from({ length: 11 }, (_, index) =>
            String(index + 1),
          ),
          packageUnit: Array.from({ length: 11 }, () => ""),
        },
        "内容量の候補は10件までです",
      ],
    ] as const;
    for (const [values, message] of cases) {
      const response = await sendMultipart(
        "POST",
        "/food-products",
        productForm({
          packageAmountG: [...values.packageAmountG],
          packageUnit: [...values.packageUnit],
        }),
      );
      expect(response.status).toBe(400);
      expect(await response.text()).toContain(message);
    }
    expect(await listProducts()).toEqual([]);
  });

  it("入力に誤りがあるときは登録せず、入力値とエラーを返す", async () => {
    const response = await sendMultipart(
      "POST",
      "/food-products",
      productForm({
        name: " ",
        kcalPer100g: "0",
        manufacturer: "<b>メーカー</b>",
      }),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      errors: {
        name: "商品名を入力してください",
        kcalPer100g: "カロリーは0より大きい値を入力してください",
      },
      input: { manufacturer: "<b>メーカー</b>" },
    });
    expect(await listProducts()).toEqual([]);
  });

  it("ブラウザで切り抜かれずに届いた画像・画像ではないファイルは登録せず、R2 にも置かない", async () => {
    const files = [
      // スクリプトが動かず、位置情報などの Exif を持ったまま届いた写真
      new File([createJpeg(4000, 3000, { exif: true })], "photo.jpg"),
      // 正方形ではない
      new File([createJpeg(800, 533)], "wide.jpg"),
      new File(["not an image"], "note.txt"),
    ];
    for (const file of files) {
      const form = productForm();
      form.append("image", file);
      const response = await sendMultipart("POST", "/food-products", form);
      expect(response.status).toBe(400);
      expect(await response.text()).toContain(
        "画像をブラウザで正方形に切り抜けませんでした",
      );
    }
    expect(await listProducts()).toEqual([]);
    expect(bucket.objects.size).toBe(0);
  });

  it("編集で内容と画像を差し替え、古い画像を R2 から削除する", async () => {
    const id = await createWithImage();
    const [oldImage] = await listImages();

    expect(await getProduct(id)).toMatchObject({
      name: "まぐろ味 カリカリ",
      imageAssetId: oldImage.id,
    });

    const form = productForm({ name: "かつお味 カリカリ", textureType: "wet" });
    const replacement = createJpeg(600, 600);
    form.append("image", new File([replacement], "photo2.jpg"));
    const response = await sendMultipart("PUT", `/food-products/${id}`, form);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id });

    expect(await listProducts()).toEqual([
      expect.objectContaining({
        name: "かつお味 カリカリ",
        texture_type: "wet",
      }),
    ]);
    const [newImage] = await listImages();
    expect(newImage).toMatchObject({
      mime_type: "image/jpeg",
      size_bytes: replacement.length,
    });
    expect(newImage.id).not.toBe(oldImage.id);
    expect(bucket.objects.has(oldImage.object_key as string)).toBe(false);
    expect(bucket.objects.has(newImage.object_key as string)).toBe(true);
  });

  it("差し替えでは、その時点の画像をすべて削除して 1 枚だけにする", async () => {
    const id = await createWithImage();
    // 同時に行われた別の差し替えで、先に画像の行が増えていた場合を再現する
    await bucket.bucket.put(`catalog_food_product/${id}/other`, JPEG_BYTES);
    await env.DB.prepare(
      `INSERT INTO media_assets (id, record_type, record_id, object_key, mime_type, size_bytes)
      VALUES ('other', 'catalog_food_product', ?1, ?2, 'image/jpeg', 1)`,
    )
      .bind(id, `catalog_food_product/${id}/other`)
      .run();

    const form = productForm();
    form.append("image", new File([createJpeg(300, 300)], "photo.jpg"));
    expect(
      (await sendMultipart("PUT", `/food-products/${id}`, form)).status,
    ).toBe(200);
    const images = await listImages();
    expect(images).toHaveLength(1);
    expect([...bucket.objects.keys()]).toEqual([images[0].object_key]);
  });

  it("差し替えでは、削除する今の画像の分を差し引いて保存容量の上限を確かめる", async () => {
    const id = await createWithImage();
    // 今の使用容量ちょうどを上限にする（同じ大きさの画像なら差し替えられる）
    env = {
      ...env,
      MEDIA_STORAGE_LIMIT_BYTES: String(JPEG_BYTES.length),
    } as Env;
    const sameSize = productForm();
    sameSize.append("image", new File([JPEG_BYTES], "photo.jpg"));
    expect(
      (await sendMultipart("PUT", `/food-products/${id}`, sameSize)).status,
    ).toBe(200);

    // 今の画像より大きい画像は、上限を超えるため差し替えない
    const larger = productForm();
    larger.append(
      "image",
      new File([createJpeg(800, 800, { padding: 100 })], "large.jpg"),
    );
    expect(
      (await sendMultipart("PUT", `/food-products/${id}`, larger)).status,
    ).toBe(507);
    expect(await listImages()).toHaveLength(1);
  });

  it("保存容量の上限を超えるときは画像を保存せず、理由を返す", async () => {
    env = { ...env, MEDIA_STORAGE_LIMIT_BYTES: "10" } as Env;
    const form = productForm();
    form.append("image", new File([JPEG_BYTES], "photo.jpg"));
    const response = await sendMultipart("POST", "/food-products", form);
    expect(response.status).toBe(507);
    expect(await response.text()).toContain("保存容量の上限を超えるため");
    expect(await listProducts()).toEqual([]);
    expect(bucket.objects.size).toBe(0);
  });

  it("編集で画像の削除を選ぶと、画像を削除する", async () => {
    const id = await createWithImage();
    const response = await sendMultipart(
      "PUT",
      `/food-products/${id}`,
      productForm({ removeImage: "1" }),
    );
    expect(response.status).toBe(200);
    expect(await listImages()).toEqual([]);
    expect(bucket.objects.size).toBe(0);
  });

  it("削除しても家に追加済みの商品は残し、追加元だけを外す", async () => {
    const id = await createWithImage();
    await env.DB.prepare(
      `INSERT INTO food_products
        (id, household_id, name, kcal_per_100g, package_amount_g, nutrition_type,
         texture_type, catalog_food_product_id)
      VALUES ('food-1', 'household-1', 'まぐろ味 カリカリ', 380, 500, 'complete', 'dry', ?1)`,
    )
      .bind(id)
      .run();
    expect((await getProduct(id)).addedCount).toBe(1);

    const response = await send("DELETE", `/api/food-products/${id}`);
    expect(response.status).toBe(200);
    expect(await listProducts()).toEqual([]);
    expect(await listImages()).toEqual([]);
    expect(bucket.objects.size).toBe(0);
    const { results } = await env.DB.prepare(
      "SELECT catalog_food_product_id FROM food_products WHERE id = 'food-1'",
    ).all<{ catalog_food_product_id: string | null }>();
    expect(results).toEqual([{ catalog_food_product_id: null }]);
  });

  it("R2 から画像を削除できなかったときは、商品と画像の行を残す", async () => {
    const id = await createWithImage();
    bucket.state.failDelete = true;
    const response = await send("DELETE", `/api/food-products/${id}`);
    expect(response.status).toBe(500);
    expect(await listProducts()).toHaveLength(1);
    expect(await listImages()).toHaveLength(1);
  });

  it("存在しない商品は 404 にする", async () => {
    expect((await request("/api/food-products/missing")).status).toBe(404);
    expect((await request("/api/food-products/missing/image")).status).toBe(
      404,
    );
    expect(
      (await sendMultipart("PUT", "/food-products/missing", productForm()))
        .status,
    ).toBe(404);
    expect((await send("DELETE", "/api/food-products/missing")).status).toBe(
      404,
    );
  });

  it("ほかのオリジンからの送信は拒否し、登録しない", async () => {
    const response = await sendMultipart(
      "POST",
      "/food-products",
      productForm(),
      EVIL_ORIGIN,
    );
    expect(response.status).toBe(403);
    expect(await listProducts()).toEqual([]);
  });
});

describe("お問い合わせ", () => {
  const MESSAGE_ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
  const OTHER_MESSAGE_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

  /** お問い合わせと、ユーザー・運営のメッセージを入れる。`messages` の日時は BASE_TIME からの秒数 */
  async function insertInquiry(
    id: string,
    userId: string,
    messages: { sender: "user" | "admin"; body: string; at: number }[],
  ) {
    const last = messages[messages.length - 1];
    await env.DB.prepare(
      `INSERT INTO inquiries (id, user_id, last_message_sender, last_message_at, created_at)
      VALUES (?1, ?2, ?3, ?4, ?5)`,
    )
      .bind(
        id,
        userId,
        last.sender,
        BASE_TIME + last.at,
        BASE_TIME + messages[0].at,
      )
      .run();
    for (const [index, message] of messages.entries()) {
      await env.DB.prepare(
        `INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at)
        VALUES (?1, ?2, ?3, ?4, ?5)`,
      )
        .bind(
          `${id}-message-${index}`,
          id,
          message.sender,
          message.body,
          BASE_TIME + message.at,
        )
        .run();
    }
  }

  async function listNotifications() {
    const { results } = await env.DB.prepare(
      "SELECT id, user_id, kind, reference_id, dedupe_key, title, body, url, status FROM notifications ORDER BY rowid",
    ).all();
    return results;
  }

  async function lastMessageSender(inquiryId: string) {
    const row = await env.DB.prepare(
      "SELECT last_message_sender FROM inquiries WHERE id = ?1",
    )
      .bind(inquiryId)
      .first<{ last_message_sender: string }>();
    return row?.last_message_sender;
  }

  async function countMessages(inquiryId: string) {
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM inquiry_messages WHERE inquiry_id = ?1",
    )
      .bind(inquiryId)
      .first<{ count: number }>();
    return row?.count;
  }

  /**
   * お問い合わせを解決済み・クローズにする（既定はメインアプリでユーザーが終えたものとして）。
   * `at` は BASE_TIME からの秒数
   */
  async function closeInquiry(
    inquiryId: string,
    status: "resolved" | "closed",
    { at = 1000, by = "user" }: { at?: number; by?: "user" | "admin" } = {},
  ) {
    await env.DB.prepare(
      "UPDATE inquiries SET status = ?1, closed_at = ?2, closed_by = ?3 WHERE id = ?4",
    )
      .bind(status, BASE_TIME + at, by, inquiryId)
      .run();
  }

  async function inquiryState(inquiryId: string) {
    return env.DB.prepare(
      "SELECT status, closed_at, closed_by FROM inquiries WHERE id = ?1",
    )
      .bind(inquiryId)
      .first();
  }

  it("返信を待っているお問い合わせ（古い順）と返信したお問い合わせ（新しい順）を分けて返す", async () => {
    await insertInquiry("inquiry-new", "user-3", [
      { sender: "user", body: "新しいお問い合わせ", at: 300 },
    ]);
    await insertInquiry("inquiry-old", "user-2", [
      { sender: "user", body: "古いお問い合わせ", at: 100 },
      { sender: "admin", body: "返信", at: 150 },
      { sender: "user", body: "続き", at: 200 },
    ]);
    await insertInquiry("inquiry-replied-1", "user-3", [
      { sender: "user", body: "返信済み 1", at: 10 },
      { sender: "admin", body: "返信", at: 20 },
    ]);
    await insertInquiry("inquiry-replied-2", "user-3", [
      { sender: "user", body: "返信済み 2", at: 30 },
      { sender: "admin", body: "返信", at: 40 },
    ]);

    const body = await getJson<InquiriesResponse>("/api/inquiries");
    expect(body.awaiting.map((item) => [item.id, item.summary])).toEqual([
      ["inquiry-old", "古いお問い合わせ"],
      ["inquiry-new", "新しいお問い合わせ"],
    ]);
    expect(body.awaiting[0]).toMatchObject({
      userId: "user-2",
      userName: "<script>alert(1)</script>",
      lastMessageSender: "user",
      lastMessageAt: new Date((BASE_TIME + 200) * 1000).toISOString(),
      createdAt: new Date((BASE_TIME + 100) * 1000).toISOString(),
    });
    expect(body.replied.map((item) => item.id)).toEqual([
      "inquiry-replied-2",
      "inquiry-replied-1",
    ]);
  });

  it("お問い合わせがなければ空の一覧を返す", async () => {
    expect(await getJson<InquiriesResponse>("/api/inquiries")).toEqual({
      awaiting: [],
      replied: [],
      closed: [],
    });
  });

  it("解決済み・クローズにしたお問い合わせは、終えた日時の新しい順に分けて返す", async () => {
    await insertInquiry("inquiry-awaiting", "user-3", [
      { sender: "user", body: "返信待ち", at: 0 },
    ]);
    await insertInquiry("inquiry-resolved", "user-3", [
      { sender: "user", body: "解決したもの", at: 10 },
    ]);
    await insertInquiry("inquiry-closed", "user-2", [
      { sender: "user", body: "クローズしたもの", at: 20 },
      { sender: "admin", body: "返信", at: 30 },
    ]);
    await closeInquiry("inquiry-resolved", "resolved", { at: 100 });
    await closeInquiry("inquiry-closed", "closed", { at: 200, by: "admin" });

    const body = await getJson<InquiriesResponse>("/api/inquiries");
    expect(body.awaiting.map((item) => item.id)).toEqual(["inquiry-awaiting"]);
    expect(body.awaiting[0]).toMatchObject({
      status: "open",
      closedAt: null,
      closedBy: null,
    });
    expect(body.replied).toEqual([]);
    expect(
      body.closed.map((item) => [
        item.id,
        item.status,
        item.closedBy,
        item.closedAt,
      ]),
    ).toEqual([
      [
        "inquiry-closed",
        "closed",
        "admin",
        new Date((BASE_TIME + 200) * 1000).toISOString(),
      ],
      [
        "inquiry-resolved",
        "resolved",
        "user",
        new Date((BASE_TIME + 100) * 1000).toISOString(),
      ],
    ]);
  });

  it("解決済みにすると、終えた日時と運営が終えたことを残し、返信の通知は残す", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);
    await send("POST", "/api/inquiries/inquiry-1/replies", {
      messageId: MESSAGE_ID,
      body: "返信",
    });

    const response = await send("POST", "/api/inquiries/inquiry-1/close", {
      status: "resolved",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result: "closed" });

    const { inquiry } = await getJson<InquiryDetailResponse>(
      "/api/inquiries/inquiry-1",
    );
    expect(inquiry).toMatchObject({
      status: "resolved",
      closedBy: "admin",
      closedAt: expect.any(String),
      lastMessageSender: "admin",
    });
    // 返信してすぐ終えても、ユーザーに返信が届くよう、通知は完了にしない
    expect(
      (await listNotifications()).map((row) => [row.body, row.status]),
    ).toEqual([["返信", "pending"]]);

    // 終えた後は返信できない。画面が見分けられるよう code を付ける
    const reply = await send("POST", "/api/inquiries/inquiry-1/replies", {
      messageId: OTHER_MESSAGE_ID,
      body: "追加の返信",
    });
    expect(reply.status).toBe(409);
    expect(await reply.json()).toEqual({
      error:
        "このお問い合わせは解決済み・クローズになっているため、返信できません。",
      code: "inquiry-closed",
    });
  });

  it("クローズにもできる", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);

    const response = await send("POST", "/api/inquiries/inquiry-1/close", {
      status: "closed",
    });
    expect(response.status).toBe(200);
    expect(await inquiryState("inquiry-1")).toMatchObject({
      status: "closed",
      closed_by: "admin",
    });
  });

  it("同じ状態で送り直すと already-closed、別の状態ですでに終えていれば 409 にし、変えない", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);
    // ユーザーが先に解決済みにしていた
    await closeInquiry("inquiry-1", "resolved");
    const before = await inquiryState("inquiry-1");

    const same = await send("POST", "/api/inquiries/inquiry-1/close", {
      status: "resolved",
    });
    expect(same.status).toBe(200);
    expect(await same.json()).toEqual({ result: "already-closed" });

    const other = await send("POST", "/api/inquiries/inquiry-1/close", {
      status: "closed",
    });
    expect(other.status).toBe(409);
    expect(await other.json()).toEqual({
      error: "このお問い合わせは、すでに解決済みになっています。",
    });
    expect(await inquiryState("inquiry-1")).toEqual(before);
  });

  it("状態が正しくなければ 400、見つからなければ 404 にする", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);

    for (const body of [{ status: "open" }, { status: "done" }, {}, null]) {
      const response = await send(
        "POST",
        "/api/inquiries/inquiry-1/close",
        body,
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "お問い合わせの状態が正しくありません",
      });
    }
    expect(await inquiryState("inquiry-1")).toMatchObject({ status: "open" });

    expect(
      (
        await send("POST", "/api/inquiries/missing/close", {
          status: "resolved",
        })
      ).status,
    ).toBe(404);
  });

  it("ほかのサイトからは終えられない", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);

    const response = await send(
      "POST",
      "/api/inquiries/inquiry-1/close",
      { status: "resolved" },
      EVIL_ORIGIN,
    );
    expect(response.status).toBe(403);
    expect(await inquiryState("inquiry-1")).toMatchObject({ status: "open" });
  });

  it("詳細は、メッセージを送った順に返す", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
      { sender: "admin", body: "返信", at: 60 },
      { sender: "user", body: "続き", at: 60 },
    ]);

    const { inquiry } = await getJson<InquiryDetailResponse>(
      "/api/inquiries/inquiry-1",
    );
    expect(inquiry).toMatchObject({
      id: "inquiry-1",
      userId: "user-3",
      userName: "はなこ",
      lastMessageSender: "user",
      status: "open",
      closedAt: null,
      closedBy: null,
    });
    expect(
      inquiry.messages.map((message) => [message.sender, message.body]),
    ).toEqual([
      ["user", "最初"],
      ["admin", "返信"],
      ["user", "続き"],
    ]);
  });

  it("見つからないお問い合わせは 404 にする", async () => {
    expect((await request("/api/inquiries/missing")).status).toBe(404);
    expect(
      (
        await send("POST", "/api/inquiries/missing/replies", {
          messageId: MESSAGE_ID,
          body: "返信",
        })
      ).status,
    ).toBe(404);
  });

  it("返信すると、メッセージを追加して返信済みにし、お問い合わせたユーザーに通知する", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "グラフが表示されません", at: 0 },
    ]);
    const reply = `  確認しました。${"あ".repeat(120)}\n`;

    const response = await send("POST", "/api/inquiries/inquiry-1/replies", {
      messageId: MESSAGE_ID,
      body: reply,
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ result: "replied" });

    const { inquiry } = await getJson<InquiryDetailResponse>(
      "/api/inquiries/inquiry-1",
    );
    expect(inquiry.lastMessageSender).toBe("admin");
    expect(inquiry.messages[1]).toMatchObject({
      id: MESSAGE_ID,
      sender: "admin",
      body: reply.trim(),
    });
    expect(inquiry.lastMessageAt).toBe(inquiry.messages[1].createdAt);
    // メインアプリの `inquiryRepliedNotificationMessage` と同じ文言・URL・重複を防ぐキー
    expect(await listNotifications()).toEqual([
      {
        id: expect.any(String),
        user_id: "user-3",
        kind: "inquiry_replied",
        reference_id: "inquiry-1",
        dedupe_key: mainInquiryRepliedDedupeKey(MESSAGE_ID),
        ...mainInquiryRepliedNotificationMessage("inquiry-1", reply.trim()),
        status: "pending",
      },
    ]);
  });

  it("新しく返信すると、同じお問い合わせへの前の返信の未対応の通知を完了にする", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);
    await insertInquiry("inquiry-2", "user-3", [
      { sender: "user", body: "別のお問い合わせ", at: 0 },
    ]);
    await send("POST", "/api/inquiries/inquiry-1/replies", {
      messageId: MESSAGE_ID,
      body: "1 通目",
    });
    await send("POST", "/api/inquiries/inquiry-2/replies", {
      messageId: "3f333df6-90a4-4fda-8dd3-9485d27cee36",
      body: "別のお問い合わせへの返信",
    });

    await send("POST", "/api/inquiries/inquiry-1/replies", {
      messageId: OTHER_MESSAGE_ID,
      body: "2 通目",
    });

    expect(
      (await listNotifications()).map((row) => [row.body, row.status]),
    ).toEqual([
      ["1 通目", "done"],
      ["別のお問い合わせへの返信", "pending"],
      ["2 通目", "pending"],
    ]);
  });

  it("同じ返信を送り直しても、メッセージと通知は 1 件にする", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);
    const payload = { messageId: MESSAGE_ID, body: "返信" };
    await send("POST", "/api/inquiries/inquiry-1/replies", payload);

    const response = await send("POST", "/api/inquiries/inquiry-1/replies", {
      ...payload,
      body: " 返信 \n",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result: "already-replied" });
    expect(await countMessages("inquiry-1")).toBe(2);
    expect(
      (await listNotifications()).map((row) => [row.body, row.status]),
    ).toEqual([["返信", "pending"]]);
  });

  it("同じ返信 ID で別の本文を送ると 409 にし、メッセージや通知を増やさない", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);
    const first = await send("POST", "/api/inquiries/inquiry-1/replies", {
      messageId: MESSAGE_ID,
      body: "返信 A",
    });
    expect(first.status).toBe(201);
    // 元の通知がなくても、別の本文で通知を作らないことを確かめる
    await env.DB.prepare("DELETE FROM notifications WHERE dedupe_key = ?1")
      .bind(mainInquiryRepliedDedupeKey(MESSAGE_ID))
      .run();
    const before = await getJson<InquiryDetailResponse>(
      "/api/inquiries/inquiry-1",
    );

    const response = await send("POST", "/api/inquiries/inquiry-1/replies", {
      messageId: MESSAGE_ID,
      body: "返信 B",
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error:
        "同じ ID で別の内容の返信が送られています。もう一度送ってください。",
    });
    expect(
      await getJson<InquiryDetailResponse>("/api/inquiries/inquiry-1"),
    ).toEqual(before);
    expect(await listNotifications()).toEqual([]);
  });

  it("解決済み・クローズにしたお問い合わせには返信せず、409 にする", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);
    await insertInquiry("inquiry-2", "user-3", [
      { sender: "user", body: "別のお問い合わせ", at: 0 },
    ]);
    await closeInquiry("inquiry-1", "resolved");
    await closeInquiry("inquiry-2", "closed");

    for (const inquiryId of ["inquiry-1", "inquiry-2"]) {
      const response = await send(
        "POST",
        `/api/inquiries/${inquiryId}/replies`,
        { messageId: crypto.randomUUID(), body: "返信" },
      );
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        error:
          "このお問い合わせは解決済み・クローズになっているため、返信できません。",
        code: "inquiry-closed",
      });
      expect(await countMessages(inquiryId)).toBe(1);
      expect(await lastMessageSender(inquiryId)).toBe("user");
    }
    expect(await listNotifications()).toEqual([]);
  });

  it("終える前に送った返信は、送り直しても already-replied にし、通知を変えない", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);
    await insertInquiry("inquiry-2", "user-3", [
      { sender: "user", body: "別のお問い合わせ", at: 0 },
    ]);
    const payload = { messageId: MESSAGE_ID, body: "返信" };
    await send("POST", "/api/inquiries/inquiry-1/replies", payload);
    await send("POST", "/api/inquiries/inquiry-2/replies", {
      messageId: OTHER_MESSAGE_ID,
      body: "別の返信",
    });
    // ユーザーが通知を完了にしてから終えた後に、運営が送り直す
    await env.DB.prepare("UPDATE notifications SET status = 'done'").run();
    await closeInquiry("inquiry-1", "resolved");
    // 終えた後の送り直しで、ほかの通知を完了にしないことも確かめる
    await env.DB.prepare(
      "UPDATE notifications SET status = 'pending' WHERE reference_id = 'inquiry-2'",
    ).run();
    await env.DB.prepare(
      "INSERT INTO notifications (id, user_id, kind, reference_id, dedupe_key, title, body, url, due_at, status) VALUES ('notification-manual', 'user-3', 'inquiry_replied', 'inquiry-1', 'inquiry_replied:manual', 'お問い合わせに返信がありました', '別の通知', '/contact/inquiry-1', ?1, 'pending')",
    )
      .bind(BASE_TIME)
      .run();

    const response = await send(
      "POST",
      "/api/inquiries/inquiry-1/replies",
      payload,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result: "already-replied" });
    expect(await countMessages("inquiry-1")).toBe(2);
    expect(
      (await listNotifications()).map((row) => [row.body, row.status]),
    ).toEqual([
      ["返信", "done"],
      ["別の返信", "pending"],
      ["別の通知", "pending"],
    ]);

    // 終えたお問い合わせで、ID を別の内容に使うと 409（ID の重なり）にする
    const conflict = await send("POST", "/api/inquiries/inquiry-1/replies", {
      messageId: MESSAGE_ID,
      body: "別の内容",
    });
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({
      error:
        "同じ ID で別の内容の返信が送られています。もう一度送ってください。",
    });
  });

  it("古い返信を送り直しても、後から送った返信の通知は完了にしない", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);
    const first = { messageId: MESSAGE_ID, body: "返信 A" };
    await send("POST", "/api/inquiries/inquiry-1/replies", first);
    await send("POST", "/api/inquiries/inquiry-1/replies", {
      messageId: OTHER_MESSAGE_ID,
      body: "返信 B",
    });

    const response = await send(
      "POST",
      "/api/inquiries/inquiry-1/replies",
      first,
    );
    expect(await response.json()).toEqual({ result: "already-replied" });
    expect(
      (await listNotifications()).map((row) => [row.body, row.status]),
    ).toEqual([
      ["返信 A", "done"],
      ["返信 B", "pending"],
    ]);
  });

  it("送り直しのあいだにユーザーが続きを送っていたら、返信待ちのままにする", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);
    const payload = { messageId: MESSAGE_ID, body: "返信" };
    await send("POST", "/api/inquiries/inquiry-1/replies", payload);
    // ユーザーが続きを送った（メインアプリの処理と同じく、最後のメッセージも更新する）
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at)
        VALUES ('follow-up', 'inquiry-1', 'user', '続き', unixepoch() + 60)`,
      ),
      env.DB.prepare(
        `UPDATE inquiries SET last_message_sender = 'user', last_message_at = unixepoch() + 60
        WHERE id = 'inquiry-1'`,
      ),
    ]);

    await send("POST", "/api/inquiries/inquiry-1/replies", payload);

    expect(await lastMessageSender("inquiry-1")).toBe("user");
  });

  it.each([
    [
      "空の内容",
      { messageId: MESSAGE_ID, body: "  " },
      "内容を入力してください",
    ],
    [
      "長すぎる内容",
      { messageId: MESSAGE_ID, body: "あ".repeat(2001) },
      "内容は2000文字以内で入力してください",
    ],
    [
      "UUID でない ID",
      { messageId: "not-uuid", body: "返信" },
      "返信の ID が正しくありません",
    ],
    ["ID がない", { body: "返信" }, "返信の ID が正しくありません"],
    ["内容がない", { messageId: MESSAGE_ID }, "内容を入力してください"],
  ])("入力に誤りがあれば 400 にする（%s）", async (_label, payload, error) => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);

    const response = await send(
      "POST",
      "/api/inquiries/inquiry-1/replies",
      payload,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error });
    expect(await countMessages("inquiry-1")).toBe(1);
    expect(await listNotifications()).toEqual([]);
  });

  it("ほかのサイトからの返信は受け付けない", async () => {
    await insertInquiry("inquiry-1", "user-3", [
      { sender: "user", body: "最初", at: 0 },
    ]);

    const response = await send(
      "POST",
      "/api/inquiries/inquiry-1/replies",
      { messageId: MESSAGE_ID, body: "返信" },
      EVIL_ORIGIN,
    );
    expect(response.status).toBe(403);
    expect(await countMessages("inquiry-1")).toBe(1);
  });
});

describe("お知らせ", () => {
  const ANNOUNCEMENT = {
    id: "0f8fad5b-d9cb-469f-a165-70867728950e",
    title: "メンテナンスのお知らせ",
    body: "10月3日の 2:00 から\n\nメンテナンスを行います。",
    sendsPush: true,
    sendsEmail: false,
  };

  async function listAnnouncementNotifications() {
    const { results } = await env.DB.prepare(
      "SELECT * FROM notifications WHERE kind = 'announcement' ORDER BY user_id",
    ).all();
    return results;
  }

  it("送ると、お知らせを保存し、すべてのユーザーに通知する", async () => {
    const before = Math.floor(Date.now() / 1000);
    const response = await send("POST", "/api/announcements", {
      ...ANNOUNCEMENT,
      title: ` ${ANNOUNCEMENT.title} `,
      body: `${ANNOUNCEMENT.body}\n`,
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ result: "sent" });

    const { announcement } = await getJson<AnnouncementResponse>(
      `/api/announcements/${ANNOUNCEMENT.id}`,
    );
    expect(announcement).toEqual({
      ...ANNOUNCEMENT,
      createdAt: expect.any(String),
    });

    const notifications = await listAnnouncementNotifications();
    expect(notifications.map((row) => row.user_id)).toEqual([
      "user-1",
      "user-2",
      "user-3",
    ]);
    expect(new Set(notifications.map((row) => row.id)).size).toBe(3);
    for (const row of notifications) {
      expect(row).toEqual({
        id: expect.stringMatching(/^[0-9a-f]{32}$/),
        cat_id: null,
        household_id: null,
        user_id: row.user_id,
        kind: "announcement",
        reference_id: ANNOUNCEMENT.id,
        dedupe_key: `announcement:${ANNOUNCEMENT.id}:${row.user_id}`,
        title: ANNOUNCEMENT.title,
        body: "10月3日の 2:00 から メンテナンスを行います。",
        url: `/announcements/${ANNOUNCEMENT.id}`,
        due_at: expect.any(Number),
        status: "pending",
        snoozed_until: null,
        read_at: null,
        pushed_at: null,
        created_at: expect.any(Number),
        updated_at: expect.any(Number),
      });
      // due_at は日本時間の時計の数字をそのまま UTC として保存し、作った日時は実際の時刻にする
      expect(Number(row.due_at)).toBeGreaterThanOrEqual(before + 9 * 3600);
      expect(Number(row.due_at)).toBeLessThan(before + 9 * 3600 + 60);
      expect(Number(row.created_at)).toBeLessThan(before + 60);
    }
  });

  it("通知の本文は、お知らせの本文の先頭だけにする", async () => {
    await send("POST", "/api/announcements", {
      ...ANNOUNCEMENT,
      body: "あ".repeat(101),
    });
    const [notification] = await listAnnouncementNotifications();
    expect(notification.body).toBe(`${"あ".repeat(100)}…`);
  });

  it("同じお知らせを送り直しても 1 回だけ送り、その間に登録したユーザーにも通知しない", async () => {
    await send("POST", "/api/announcements", ANNOUNCEMENT);
    await env.DB.prepare(
      "INSERT INTO users (id, name) VALUES ('user-4', 'じろう')",
    ).run();

    const response = await send("POST", "/api/announcements", ANNOUNCEMENT);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result: "already-sent" });
    expect(await listAnnouncementNotifications()).toHaveLength(3);
  });

  it("同じ ID で内容の違うお知らせは 409 にし、送らない", async () => {
    await send("POST", "/api/announcements", ANNOUNCEMENT);
    for (const changed of [
      { title: "別のタイトル" },
      { body: "別の本文" },
      { sendsPush: false },
      { sendsEmail: true },
    ]) {
      const response = await send("POST", "/api/announcements", {
        ...ANNOUNCEMENT,
        ...changed,
      });
      expect(response.status).toBe(409);
    }
    expect(await listAnnouncementNotifications()).toHaveLength(3);
    const { announcement } = await getJson<AnnouncementResponse>(
      `/api/announcements/${ANNOUNCEMENT.id}`,
    );
    expect(announcement).toMatchObject(ANNOUNCEMENT);
  });

  it("入力に誤りがあれば 400 にし、送らない", async () => {
    for (const [changed, error] of [
      [{ id: "not-uuid" }, "お知らせの ID が正しくありません"],
      [{ sendsPush: "1" }, "送る方法が正しくありません"],
      [{ sendsEmail: undefined }, "送る方法が正しくありません"],
      [{ title: " " }, "タイトルを入力してください"],
      [{ title: "あ".repeat(51) }, "タイトルは50文字以内で入力してください"],
      [{ body: "\n" }, "本文を入力してください"],
      [{ body: "あ".repeat(5001) }, "本文は5000文字以内で入力してください"],
    ] as const) {
      const response = await send("POST", "/api/announcements", {
        ...ANNOUNCEMENT,
        ...changed,
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error });
    }
    expect((await send("POST", "/api/announcements", null)).status).toBe(400);
    expect(await listAnnouncementNotifications()).toEqual([]);
  });

  it("ほかのサイトからは送れない", async () => {
    const response = await send(
      "POST",
      "/api/announcements",
      ANNOUNCEMENT,
      EVIL_ORIGIN,
    );
    expect(response.status).toBe(403);
    expect(await listAnnouncementNotifications()).toEqual([]);
  });

  it("一覧は送った日時の新しい順に、本文を除いて返す。見つからない詳細は 404 にする", async () => {
    await env.DB.prepare(
      `INSERT INTO announcements (id, title, body, sends_push, sends_email, created_at) VALUES
        ('old', '古いお知らせ', '本文', 0, 1, ${BASE_TIME}),
        ('new', '新しいお知らせ', '本文', 1, 0, ${BASE_TIME + 60})`,
    ).run();
    const { announcements } =
      await getJson<AnnouncementsResponse>("/api/announcements");
    expect(announcements).toEqual([
      {
        id: "new",
        title: "新しいお知らせ",
        sendsPush: true,
        sendsEmail: false,
        createdAt: new Date((BASE_TIME + 60) * 1000).toISOString(),
      },
      {
        id: "old",
        title: "古いお知らせ",
        sendsPush: false,
        sendsEmail: true,
        createdAt: new Date(BASE_TIME * 1000).toISOString(),
      },
    ]);
    expect((await request("/api/announcements/missing")).status).toBe(404);
  });
});

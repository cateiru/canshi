import { type Context, Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import type { JWTVerifyGetKey } from "jose";
import { parseAnnouncement } from "./announcements/send";
import type {
  AnnouncementResponse,
  AnnouncementsResponse,
  CatalogFoodProductInvalidResponse,
  CatalogFoodProductResponse,
  CatalogFoodProductSavedResponse,
  CatalogFoodProductsResponse,
  ChangeResponse,
  CloseInquiryResponse,
  ErrorResponse,
  HouseholdDetailResponse,
  HouseholdsResponse,
  InquiriesResponse,
  InquiryClosedErrorResponse,
  InquiryDetailResponse,
  Json,
  McpProvidersResponse,
  OverviewResponse,
  ReplyToInquiryResponse,
  SendAnnouncementResponse,
  UserDetailResponse,
  UsersResponse,
} from "./api/types";
import {
  ACCESS_JWT_HEADER,
  readAccessConfig,
  verifyAccessIdentity,
} from "./audit/accessIdentity";
import {
  type AuditAction,
  type AuditDetails,
  type AuditEntry,
  type AuditTarget,
  buildAuditRecord,
  writeAuditLog,
} from "./audit/auditLog";
import {
  type CatalogFoodProductErrors,
  type FormBody,
  type ParsedCatalogFoodProductForm,
  parseCatalogFoodProductForm,
  toInput,
} from "./catalog/form";
import { type CheckedImage, checkCatalogImage } from "./catalog/image";
import { resolveStorageLimitBytes } from "./catalog/storage";
import {
  getAnnouncement,
  listAnnouncements,
  sendAnnouncement,
} from "./db/announcements";
import {
  createCatalogFoodProduct,
  deleteCatalogFoodProduct,
  getCatalogFoodProduct,
  getCatalogImage,
  listCatalogFoodProducts,
  StorageLimitError,
  updateCatalogFoodProduct,
} from "./db/catalogFoodProducts";
import { type AdminDb, createAdminDb } from "./db/client";
import {
  closeInquiry,
  getInquiry,
  listInquiries,
  replyToInquiry,
} from "./db/inquiries";
import { listMcpProviders } from "./db/mcpConnections";
import {
  addHouseholdMember,
  deleteUserSessions,
  getHouseholdDetail,
  getOverview,
  getUserDetail,
  listHouseholds,
  listUserOptions,
  listUsers,
  removeHouseholdMember,
  updateUserRole,
} from "./db/queries";
import { parseCloseInquiry } from "./inquiries/close";
import { parseInquiryReply } from "./inquiries/reply";
import { INQUIRY_CLOSED_STATUS_LABEL } from "./models";

type AppEnv = {
  Bindings: Env;
  /** `audit` は、書き込みの API のハンドラーが記録する操作の種類・対象・内容（監査ログに出す） */
  Variables: { db: AdminDb; audit?: AuditEntry };
};

/** 監査ログに残す、入力された文字列（権限の名前など）の長さの上限 */
const MAX_AUDIT_TEXT_LENGTH = 50;

/** 書き込みの API で、これから行う操作の種類と対象を監査ログに記録する（ハンドラーの最初に呼ぶ） */
function audit(
  c: Context<AppEnv>,
  action: AuditAction,
  target: AuditTarget,
  details?: AuditDetails,
) {
  c.set("audit", { action, target, details });
}

/** 処理のあとに分かった対象（登録した商品の ID など）・内容（結果など）を、監査ログの記録に足す */
function updateAudit(
  c: Context<AppEnv>,
  patch: { target?: AuditTarget; details?: AuditDetails },
) {
  const current = c.var.audit;
  if (!current) {
    return;
  }
  c.set("audit", {
    ...current,
    target: { ...current.target, ...patch.target },
    details: { ...current.details, ...patch.details },
  });
}

/**
 * 値を JSON の型にする。日時（`Date`）は `c.json` が文字列にするため、型だけを合わせる
 * （`api/types.ts` の `Json`）
 */
function toJson<T>(value: T): Json<T> {
  return value as unknown as Json<T>;
}

function notFound(c: Context<AppEnv>, error = "見つかりませんでした") {
  return c.json<ErrorResponse>({ error }, 404);
}

/** JSON の本文のうち、文字列の項目を読む。本文が JSON でない・項目が文字列でないときは空文字列 */
async function readJsonText(c: Context<AppEnv>, key: string) {
  const body: unknown = await c.req.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return "";
  }
  const value = (body as Record<string, unknown>)[key];
  return typeof value === "string" ? value : "";
}

/** 画像を選んでいれば検証する。選んでいなければ null */
async function checkImage(file: File | null): Promise<CheckedImage | null> {
  return file ? checkCatalogImage(file) : null;
}

/** 共通のごはん商品の登録・更新で、入力に誤りがあるときの応答 */
function invalidCatalogInput(
  c: Context<AppEnv>,
  parsed: ParsedCatalogFoodProductForm,
  errors: CatalogFoodProductErrors,
  status: 400 | 507,
) {
  return c.json<CatalogFoodProductInvalidResponse>(
    {
      errors,
      input: parsed.ok ? toInput(parsed.values) : parsed.input,
    },
    status,
  );
}

/**
 * 管理画面の JSON の API（`/api/*`）。画面（`client/`）は Vite でビルドした React の SPA で、
 * Workers の静的アセットとして配信し、この API を呼んで表示・書き込みを行う
 */
function createApi() {
  const api = new Hono<AppEnv>();

  api.get("/overview", async (c) =>
    c.json<OverviewResponse>(await getOverview(c.var.db)),
  );

  api.get("/users", async (c) => {
    const users = await listUsers(c.var.db);
    return c.json<UsersResponse>({ users: toJson(users) });
  });

  api.get("/users/:userId", async (c) => {
    const user = await getUserDetail(c.var.db, c.req.param("userId"));
    if (!user) {
      return notFound(c, "ユーザーが見つかりませんでした");
    }
    return c.json<UserDetailResponse>({ user: toJson(user) });
  });

  // ユーザーのアプリ全体の権限を変える
  api.post("/users/:userId/role", async (c) => {
    const userId = c.req.param("userId");
    const role = await readJsonText(c, "role");
    audit(
      c,
      "user.role.update",
      { userId },
      { role: role.slice(0, MAX_AUDIT_TEXT_LENGTH) },
    );
    const result = await updateUserRole(c.var.db, userId, role);
    return c.json<ChangeResponse>(result, result.ok ? 200 : 400);
  });

  // ユーザーをすべての端末からログアウトさせる（ログインセッションをすべて削除する）
  api.delete("/users/:userId/sessions", async (c) => {
    const userId = c.req.param("userId");
    audit(c, "user.sessions.delete", { userId });
    const deleted = await deleteUserSessions(c.var.db, userId);
    updateAudit(c, { details: { deletedSessions: deleted } });
    return c.json<ChangeResponse>({ ok: true });
  });

  api.get("/households", async (c) => {
    const households = await listHouseholds(c.var.db);
    return c.json<HouseholdsResponse>({ households: toJson(households) });
  });

  api.get("/households/:householdId", async (c) => {
    const [household, users] = await Promise.all([
      getHouseholdDetail(c.var.db, c.req.param("householdId")),
      listUserOptions(c.var.db),
    ]);
    if (!household) {
      return notFound(c, "家が見つかりませんでした");
    }
    return c.json<HouseholdDetailResponse>({
      household: toJson(household),
      users,
    });
  });

  // ユーザーを家のメンバーとして追加する
  api.post("/households/:householdId/members", async (c) => {
    const householdId = c.req.param("householdId");
    const userId = await readJsonText(c, "userId");
    audit(c, "household.member.add", { householdId, userId });
    const result = await addHouseholdMember(c.var.db, householdId, userId);
    return c.json<ChangeResponse>(result, result.ok ? 200 : 400);
  });

  // ユーザーを家から外す（オーナーは外せない）
  api.delete("/households/:householdId/members/:userId", async (c) => {
    const householdId = c.req.param("householdId");
    const userId = c.req.param("userId");
    audit(c, "household.member.remove", { householdId, userId });
    const result = await removeHouseholdMember(c.var.db, householdId, userId);
    return c.json<ChangeResponse>(result, result.ok ? 200 : 400);
  });

  api.get("/food-products", async (c) => {
    const products = await listCatalogFoodProducts(c.var.db);
    return c.json<CatalogFoodProductsResponse>({ products: toJson(products) });
  });

  // 共通のごはん商品を登録する（multipart/form-data。項目は catalog/form.ts を参照）
  api.post("/food-products", async (c) => {
    audit(c, "catalog_food_product.create", {});
    const parsed = parseCatalogFoodProductForm(
      (await c.req.parseBody({ all: true })) as FormBody,
    );
    if (!parsed.ok) {
      return invalidCatalogInput(c, parsed, parsed.errors, 400);
    }
    const image = await checkImage(parsed.image);
    if (image?.ok === false) {
      return invalidCatalogInput(c, parsed, { image: image.error }, 400);
    }
    updateAudit(c, { details: { image: image ? "added" : "none" } });
    try {
      const id = await createCatalogFoodProduct(
        c.var.db,
        c.env.MEDIA_BUCKET,
        parsed.values,
        image,
        resolveStorageLimitBytes(c.env),
      );
      updateAudit(c, { target: { productId: id } });
      return c.json<CatalogFoodProductSavedResponse>({ id }, 201);
    } catch (error) {
      if (error instanceof StorageLimitError) {
        return invalidCatalogInput(c, parsed, { image: error.message }, 507);
      }
      throw error;
    }
  });

  api.get("/food-products/:productId", async (c) => {
    const product = await getCatalogFoodProduct(
      c.var.db,
      c.req.param("productId"),
    );
    if (!product) {
      return notFound(c, "共通のごはん商品が見つかりませんでした");
    }
    return c.json<CatalogFoodProductResponse>({ product: toJson(product) });
  });

  // 共通のごはん商品を更新する（家に追加済みの商品には反映しない）
  api.put("/food-products/:productId", async (c) => {
    const productId = c.req.param("productId");
    audit(c, "catalog_food_product.update", { productId });
    const parsed = parseCatalogFoodProductForm(
      (await c.req.parseBody({ all: true })) as FormBody,
    );
    if (!parsed.ok) {
      return invalidCatalogInput(c, parsed, parsed.errors, 400);
    }
    const image = await checkImage(parsed.image);
    if (image?.ok === false) {
      return invalidCatalogInput(c, parsed, { image: image.error }, 400);
    }
    updateAudit(c, {
      details: {
        image: image
          ? "replaced"
          : parsed.removeImage
            ? "removed"
            : "unchanged",
      },
    });
    try {
      const updated = await updateCatalogFoodProduct(
        c.var.db,
        c.env.MEDIA_BUCKET,
        productId,
        parsed.values,
        {
          image,
          removeImage: parsed.removeImage,
          storageLimitBytes: resolveStorageLimitBytes(c.env),
        },
      );
      if (!updated) {
        return notFound(c, "共通のごはん商品が見つかりませんでした");
      }
      return c.json<CatalogFoodProductSavedResponse>({ id: productId });
    } catch (error) {
      if (error instanceof StorageLimitError) {
        return invalidCatalogInput(c, parsed, { image: error.message }, 507);
      }
      throw error;
    }
  });

  // 共通のごはん商品を削除する（家に追加済みの商品は残る）
  api.delete("/food-products/:productId", async (c) => {
    const productId = c.req.param("productId");
    audit(c, "catalog_food_product.delete", { productId });
    const deleted = await deleteCatalogFoodProduct(
      c.var.db,
      c.env.MEDIA_BUCKET,
      productId,
    );
    if (!deleted) {
      return notFound(c, "共通のごはん商品が見つかりませんでした");
    }
    return c.json<ChangeResponse>({ ok: true });
  });

  // 共通のごはん商品の画像。一覧・編集フォームで表示する
  api.get("/food-products/:productId/image", async (c) => {
    const image = await getCatalogImage(c.var.db, c.req.param("productId"));
    const object = image ? await c.env.MEDIA_BUCKET.get(image.objectKey) : null;
    if (!image || !object) {
      return notFound(c);
    }
    return c.body(object.body, 200, { "Content-Type": image.mimeType });
  });

  api.get("/inquiries", async (c) => {
    const { awaiting, replied, closed } = await listInquiries(c.var.db);
    return c.json<InquiriesResponse>({
      awaiting: toJson(awaiting),
      replied: toJson(replied),
      closed: toJson(closed),
    });
  });

  api.get("/inquiries/:inquiryId", async (c) => {
    const inquiry = await getInquiry(c.var.db, c.req.param("inquiryId"));
    if (!inquiry) {
      return notFound(c, "お問い合わせが見つかりませんでした");
    }
    return c.json<InquiryDetailResponse>({ inquiry: toJson(inquiry) });
  });

  // お問い合わせに返信し、お問い合わせたユーザーに通知する
  api.post("/inquiries/:inquiryId/replies", async (c) => {
    const inquiryId = c.req.param("inquiryId");
    // 返信の本文は監査ログに入れない（メッセージの ID で、D1 の inquiry_messages から引ける）
    audit(c, "inquiry.reply", { inquiryId });
    const parsed = parseInquiryReply(await c.req.json().catch(() => null));
    if (!parsed.ok) {
      return c.json<ErrorResponse>({ error: parsed.error }, 400);
    }
    updateAudit(c, { details: { messageId: parsed.messageId } });
    const result = await replyToInquiry(
      c.var.db,
      inquiryId,
      parsed.messageId,
      parsed.body,
    );
    updateAudit(c, { details: { result } });
    if (result === "not-found") {
      return notFound(c, "お問い合わせが見つかりませんでした");
    }
    if (result === "conflict") {
      return c.json<ErrorResponse>(
        {
          error:
            "同じ ID で別の内容の返信が送られています。もう一度送ってください。",
        },
        409,
      );
    }
    if (result === "closed") {
      return c.json<InquiryClosedErrorResponse>(
        {
          error:
            "このお問い合わせは解決済み・クローズになっているため、返信できません。",
          code: "inquiry-closed",
        },
        409,
      );
    }
    return c.json<ReplyToInquiryResponse>(
      { result },
      result === "replied" ? 201 : 200,
    );
  });

  // お問い合わせを運営として解決済み・クローズにする。終えた後は戻せない
  api.post("/inquiries/:inquiryId/close", async (c) => {
    const inquiryId = c.req.param("inquiryId");
    audit(c, "inquiry.close", { inquiryId });
    const status = parseCloseInquiry(await c.req.json().catch(() => null));
    if (!status) {
      return c.json<ErrorResponse>(
        { error: "お問い合わせの状態が正しくありません" },
        400,
      );
    }
    updateAudit(c, { details: { status } });
    const closed = await closeInquiry(c.var.db, inquiryId, status);
    // 別の状態で先に終えられていたとき（ユーザーが終えた・ほかの管理者が終えた）は、変えずに 409 にする
    const current =
      closed.result === "already-closed" && closed.current !== status
        ? closed.current
        : null;
    // 実際に変えたか（closed）、同じ操作の送り直しか、ほかの操作で先に終えられていたか
    updateAudit(c, {
      details: { result: current ? "conflict" : closed.result },
    });
    if (closed.result === "not-found") {
      return notFound(c, "お問い合わせが見つかりませんでした");
    }
    if (current) {
      return c.json<ErrorResponse>(
        {
          error: `このお問い合わせは、すでに${INQUIRY_CLOSED_STATUS_LABEL[current]}になっています。`,
        },
        409,
      );
    }
    return c.json<CloseInquiryResponse>({ result: closed.result });
  });

  api.get("/announcements", async (c) => {
    const announcements = await listAnnouncements(c.var.db);
    return c.json<AnnouncementsResponse>({
      announcements: toJson(announcements),
    });
  });

  api.get("/announcements/:announcementId", async (c) => {
    const announcement = await getAnnouncement(
      c.var.db,
      c.req.param("announcementId"),
    );
    if (!announcement) {
      return notFound(c, "お知らせが見つかりませんでした");
    }
    return c.json<AnnouncementResponse>({ announcement: toJson(announcement) });
  });

  // お知らせを、すべてのユーザーに送る。送った後は取り消せない
  api.post("/announcements", async (c) => {
    audit(c, "announcement.send", {});
    const parsed = parseAnnouncement(await c.req.json().catch(() => null));
    if (!parsed.ok) {
      return c.json<ErrorResponse>({ error: parsed.error }, 400);
    }
    const { id, sendsPush, sendsEmail } = parsed.values;
    // タイトル・本文は監査ログに入れない（お知らせの ID で、D1 の announcements から引ける）
    updateAudit(c, {
      target: { announcementId: id },
      details: { sendsPush, sendsEmail },
    });
    const result = await sendAnnouncement(c.var.db, parsed.values);
    updateAudit(c, { details: { result } });
    if (result === "conflict") {
      return c.json<ErrorResponse>(
        {
          error:
            "同じ ID で別の内容のお知らせが送られています。送ったお知らせの一覧を確かめてください。",
        },
        409,
      );
    }
    return c.json<SendAnnouncementResponse>(
      { result },
      result === "sent" ? 201 : 200,
    );
  });

  // AI のアプリ（MCP クライアント）のプロバイダーごとの接続の件数
  api.get("/ai-connections", async (c) =>
    c.json<McpProvidersResponse>({
      providers: await listMcpProviders(c.var.db),
    }),
  );

  return api;
}

/**
 * 管理画面のアプリ。アクセス制御は Cloudflare Access（管理者だけを許可する
 * Self-hosted アプリケーション）に任せ、アプリ内では認証しない
 * （docs/deploy.md の「管理画面」節）。
 *
 * すべてのリクエストをこの Worker が受け（`wrangler.jsonc` の `assets.run_worker_first`）、
 * `/api/*` は API で、それ以外は静的アセット（ビルドした SPA）で返す。静的アセットにない
 * パス（`/users` など）は SPA の index.html を返す（`not_found_handling`）。
 *
 * `accessJwks` は、テストで Access の JWT の公開鍵を差し替えるときに渡す
 */
export function createApp(options: { accessJwks?: JWTVerifyGetKey } = {}) {
  const app = new Hono<AppEnv>();

  app.use(secureHeaders());

  // 書き込み（GET・HEAD 以外）の API への送信を、断ったもの・失敗したものも含めて 1 件ずつ監査ログに出す
  // （audit/auditLog.ts）。ほかのサイトからの送信として断ったものも残すため、Origin を確かめる前に置く。
  // 操作した人は Access の JWT から読む（audit/accessIdentity.ts）。Access より手前で断られた送信は、
  // Access のログで追う
  app.use("/api/*", async (c, next) => {
    const method = c.req.method;
    if (method === "GET" || method === "HEAD") {
      await next();
      return;
    }
    const startedAt = new Date();
    // 公開鍵の取得を待たずに処理を進める（verifyAccessIdentity は例外を投げない）
    const identity = verifyAccessIdentity(
      c.req.header(ACCESS_JWT_HEADER),
      readAccessConfig(c.env),
      options.accessJwks,
    );
    await next();
    writeAuditLog(
      buildAuditRecord({
        startedAt,
        identity: await identity,
        entry: c.var.audit,
        method,
        path: c.req.path,
        status: c.res.status,
      }),
    );
  });

  app.use("/api/*", async (c, next) => {
    // Cloudflare Access の Cookie はほかのサイトからの送信にも付きうるため、書き込み
    // （GET・HEAD 以外）は同じオリジンの画面からのものだけを受け付ける。ブラウザは GET・HEAD
    // 以外の送信には、同じオリジンでも Origin を付ける
    const method = c.req.method;
    if (
      method !== "GET" &&
      method !== "HEAD" &&
      c.req.header("Origin") !== new URL(c.req.url).origin
    ) {
      return c.json<ErrorResponse>(
        { error: "ほかのサイトからの送信は受け付けません" },
        403,
      );
    }
    c.set("db", createAdminDb(c.env.DB));
    await next();
    // 全ユーザー・全家の情報を含むため、ブラウザや中間のキャッシュに残さない
    c.header("Cache-Control", "no-store");
  });

  app.route("/api", createApi());
  // 存在しない API は、SPA の index.html ではなく 404 の JSON にする
  app.all("/api/*", (c) => notFound(c));

  app.all("*", async (c) => {
    // 静的アセットの応答のヘッダーは書き換えられないため、作り直して secureHeaders を付けられるようにする
    const response = await c.env.ASSETS.fetch(c.req.raw);
    return new Response(response.body, response);
  });

  return app;
}

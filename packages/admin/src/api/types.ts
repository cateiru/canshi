/**
 * 管理画面の API（`/api/*`、`app.ts`）の JSON の型。画面（`client/`）とサーバーの両方で使うため、
 * D1・Drizzle・Workers の型に依存しないこと
 */

import type {
  CatalogFoodProductErrors,
  CatalogFoodProductInput,
} from "../catalog/form";
import type {
  AdminHousehold,
  AdminHouseholdDetail,
  AdminUser,
  AdminUserDetail,
  Announcement,
  AnnouncementSummary,
  CatalogFoodProduct,
  InquiryClosedStatus,
  InquiryDetail,
  InquirySummary,
  McpProvider,
  Overview,
  UserOption,
} from "../models";

/** JSON にした値の型。日時（`Date`）は ISO 8601 の文字列になる */
export type Json<T> = T extends Date
  ? string
  : T extends readonly (infer U)[]
    ? Json<U>[]
    : T extends object
      ? { [K in keyof T]: Json<T[K]> }
      : T;

export type OverviewResponse = Json<Overview>;

export type UserJson = Json<AdminUser>;

export interface UsersResponse {
  users: UserJson[];
}

export type HouseholdJson = Json<AdminHousehold>;

export interface HouseholdsResponse {
  households: HouseholdJson[];
}

export type UserOptionJson = Json<UserOption>;

export type UserDetailJson = Json<AdminUserDetail>;

export interface UserDetailResponse {
  user: UserDetailJson;
}

export type HouseholdDetailJson = Json<AdminHouseholdDetail>;

export interface HouseholdDetailResponse {
  household: HouseholdDetailJson;
  /** 全ユーザー（メンバーとして追加する候補と、追加・削除の結果の表示に使う） */
  users: UserOptionJson[];
}

export type CatalogFoodProductJson = Json<CatalogFoodProduct>;

export interface CatalogFoodProductsResponse {
  products: CatalogFoodProductJson[];
}

export interface CatalogFoodProductResponse {
  product: CatalogFoodProductJson;
}

/** 共通のごはん商品の登録・更新が終わったときの応答 */
export interface CatalogFoodProductSavedResponse {
  id: string;
}

/**
 * 共通のごはん商品の登録・更新で、入力に誤りがある・保存容量が足りないときの応答
 * （400・507）。`input` は送られた入力を読み直したもの（入力欄の値は画面が持っているため参考）
 */
export interface CatalogFoodProductInvalidResponse {
  errors: CatalogFoodProductErrors;
  input?: CatalogFoodProductInput;
}

export type InquirySummaryJson = Json<InquirySummary>;

export interface InquiriesResponse {
  /** やりとりを続けていて、返信を待っているお問い合わせ（待っている時間の長い順） */
  awaiting: InquirySummaryJson[];
  /** やりとりを続けていて、返信したお問い合わせ（最後のメッセージの新しい順） */
  replied: InquirySummaryJson[];
  /** 解決済み・クローズにしたお問い合わせ（終えた日時の新しい順） */
  closed: InquirySummaryJson[];
}

export type InquiryDetailJson = Json<InquiryDetail>;

export interface InquiryDetailResponse {
  inquiry: InquiryDetailJson;
}

/** お問い合わせへの返信の本文。`messageId` は画面がフォームごとに決める UUID（送り直しても 1 件にする） */
export interface ReplyToInquiryRequest {
  messageId: string;
  body: string;
}

/** お問い合わせに返信した結果。同じ `messageId` で送り直したときは `already-replied` */
export interface ReplyToInquiryResponse {
  result: "replied" | "already-replied";
}

/**
 * 解決済み・クローズのお問い合わせに返信しようとしたときの応答（409）。同じ 409 の、返信の ID の
 * 重なりと見分けられるよう `code` を付ける
 */
export interface InquiryClosedErrorResponse extends ErrorResponse {
  code: "inquiry-closed";
}

/** お問い合わせを解決済み・クローズにする */
export interface CloseInquiryRequest {
  status: InquiryClosedStatus;
}

/**
 * お問い合わせを終えた結果。同じ状態ですでに終えていたときは `already-closed`。
 * 別の状態で終えていたときは 409（`ErrorResponse`）
 */
export interface CloseInquiryResponse {
  result: "closed" | "already-closed";
}

export type AnnouncementSummaryJson = Json<AnnouncementSummary>;

export interface AnnouncementsResponse {
  /** 送った日時の新しい順 */
  announcements: AnnouncementSummaryJson[];
}

export type AnnouncementJson = Json<Announcement>;

export interface AnnouncementResponse {
  announcement: AnnouncementJson;
}

/** お知らせを送る。`id` は画面が決める UUID（送り直しても 1 回だけ送る） */
export interface SendAnnouncementRequest {
  id: string;
  title: string;
  body: string;
  sendsPush: boolean;
  sendsEmail: boolean;
}

/** お知らせを送った結果。同じ `id` で同じ内容を送り直したときは `already-sent` */
export interface SendAnnouncementResponse {
  result: "sent" | "already-sent";
}

export type McpProviderJson = Json<McpProvider>;

export interface McpProvidersResponse {
  /** アイコンを見分けられるアプリ（接続が無いものも含む）、見分けられないプロバイダーの順 */
  providers: McpProviderJson[];
}

/** 権限の変更・メンバーの追加と削除の結果。失敗したときは 400 で返す */
export type ChangeResponse = { ok: true } | { ok: false; error: string };

/** エラーの応答（404 など） */
export interface ErrorResponse {
  error: string;
}

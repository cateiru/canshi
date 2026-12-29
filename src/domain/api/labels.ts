import type { ApiTokenExpiration } from "./apiToken";

export const API_TOKEN_EXPIRATION_LABEL: Record<ApiTokenExpiration, string> = {
  "1d": "1日",
  "7d": "7日",
  "30d": "30日",
  "90d": "90日",
  none: "期限なし",
};

/** 「読む」「書く」に分ける前に発行したトークンの案内 */
export const LEGACY_API_TOKEN_MESSAGE =
  "このトークンは、前の版の API（/api/v1）のものです。新しい API では使えないため、新しいトークンを発行してください";

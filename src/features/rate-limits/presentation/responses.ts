import { RATE_LIMIT_PERIOD_SECONDS } from "@/domain/rate-limits/rateLimitPolicy";

/**
 * 制限したとき（429）の応答に付けるヘッダー。`Retry-After` で、数が戻るまでの秒数を知らせる
 */
export function rateLimitedHeaders(): Record<string, string> {
  return {
    "Retry-After": String(RATE_LIMIT_PERIOD_SECONDS),
    "Cache-Control": "no-store",
  };
}

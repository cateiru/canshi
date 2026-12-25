import type { User } from "@/db/schema";
import type { EmailEnv } from "@/features/email-notifications/infrastructure/emailSender";
import type { MediaEnv } from "@/features/media/infrastructure/storage";
import type { RateLimitEnv } from "@/features/rate-limits/infrastructure/rateLimiter";

/**
 * GraphQL のリゾルバーに渡す値。リクエストごとに作る。
 * ログインの確認は GraphQL を実行する前に済ませる（`./handler.ts`）ため、`user` は必ずある
 */
export interface GraphqlContext {
  /** ログイン中のユーザー */
  user: User;
  env: GraphqlEnv;
}

/** GraphQL から使うバインディング。D1・R2 は、リゾルバーから application・queries の関数に渡す */
export type GraphqlEnv = MediaEnv & RateLimitEnv & EmailEnv;

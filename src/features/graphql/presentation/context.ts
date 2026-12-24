import type { User } from "@/db/schema";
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

/** GraphQL から使うバインディング。D1 はリゾルバーから application・queries の関数に渡す */
export type GraphqlEnv = Pick<Env, "DB"> & RateLimitEnv;

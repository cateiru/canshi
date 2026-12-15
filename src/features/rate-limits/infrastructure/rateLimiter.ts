import { getCloudflareContext } from "@opennextjs/cloudflare";
import { logError } from "@/features/shared/logError";
import {
  RATE_LIMIT_BINDINGS,
  type RateLimitBindingName,
  type RateLimitScope,
  type RateLimitSubject,
  rateLimitKey,
} from "../domain/rateLimitPolicy";

/**
 * レート制限のバインディング。テストなど、バインディングのない環境では制限しない
 */
export type RateLimitEnv = Partial<Pick<Env, RateLimitBindingName>>;

/**
 * `limit()` の `delta`（1 回の重み）。`wrangler types` で生成した型（`worker-configuration.d.ts`）は、
 * 生成したときの workerd の版が古く `delta` を持たないため補う。`delta` は正の整数で、省略すると 1
 */
type WeightedRateLimit = {
  limit(options: { key: string; delta?: number }): Promise<RateLimitOutcome>;
};

export type RateLimitOptions = {
  /** 1 回の重み（正の整数）。省略すると 1 */
  cost?: number;
  /**
   * バインディング。省略すると `getCloudflareContext()` から取る。Next.js（OpenNext）の外で動く
   * `src/worker.ts`・AI との接続（MCP）からは明示的に渡す
   */
  env?: RateLimitEnv;
};

/**
 * スコープ・相手ごとの数を 1 回分（`cost`）増やし、上限を超えていたら true を返す。
 * 超えていたときは数を増やさない（Workers Rate Limiting の動き）。
 *
 * バインディングがない・数を確かめられなかったときは、利用者の操作を止めないよう制限しない（false）
 */
export async function isRateLimited(
  scope: RateLimitScope,
  subject: RateLimitSubject,
  { cost = 1, env }: RateLimitOptions = {},
): Promise<boolean> {
  try {
    const binding: WeightedRateLimit | undefined = (env ??
      (getCloudflareContext().env as RateLimitEnv))[RATE_LIMIT_BINDINGS[scope]];
    if (!binding) {
      return false;
    }
    const key = rateLimitKey(scope, subject);
    const { success } = await binding.limit(
      cost > 1 ? { key, delta: Math.ceil(cost) } : { key },
    );
    return !success;
  } catch (error) {
    logError(`レート制限を確かめられませんでした（${scope}）`, error);
    return false;
  }
}

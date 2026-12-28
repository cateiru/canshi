/**
 * テスト用の Workers Rate Limiting のバインディング。キーごとに `delta` の合計を数え、
 * 合計が `limit` に達したら断る（Workers Rate Limiting と同じく、達するまでは `delta` で超えても通し、
 * 断った呼び出しは数えない）。期間による数の戻りは扱わない
 */
export function createFakeRateLimiter(limit: number) {
  const counts = new Map<string, number>();
  const calls: { key: string; delta: number }[] = [];
  return {
    calls,
    async limit({ key, delta = 1 }: { key: string; delta?: number }) {
      calls.push({ key, delta });
      const count = counts.get(key) ?? 0;
      if (count >= limit) {
        return { success: false };
      }
      counts.set(key, count + delta);
      return { success: true };
    },
  } satisfies RateLimit & { calls: unknown[] };
}

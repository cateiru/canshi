import { forwardToMackerel } from "./mackerel";

/**
 * ほかの Worker（`tail_consumers` にこの Worker を指定したもの）の実行の記録を受け取り、構造化イベント
 * （`event` を持つ console の出力）と失敗の要約を Mackerel のログに送る Tail Worker（送るものは `otlp.ts`）。
 * HTTP のリクエストは受けない
 */
export default {
  async tail(events, env) {
    await forwardToMackerel(events, env.MACKEREL_API_KEY, {
      observedAt: Date.now(),
    });
  },
} satisfies ExportedHandler<Env>;

import { forwardToMackerel } from "./mackerel";

/**
 * ほかの Worker（`tail_consumers` にこの Worker を指定したもの）の実行の記録を受け取り、console の出力と
 * 例外を Mackerel のログに送る Tail Worker。HTTP のリクエストは受けない
 */
export default {
  async tail(events, env) {
    await forwardToMackerel(events, env.MACKEREL_API_KEY, {
      observedAt: Date.now(),
    });
  },
} satisfies ExportedHandler<Env>;

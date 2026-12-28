// `wrangler types` は wrangler.jsonc にないシークレットの型を作らないため、ここで足す
// （worker-configuration.d.ts の `Env` に合わさる）
interface Env {
  /** Mackerel の API キー（Write 権限）。`wrangler secret put MACKEREL_API_KEY` で設定する */
  MACKEREL_API_KEY?: string;
}

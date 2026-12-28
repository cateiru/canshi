// `wrangler types` は wrangler.jsonc にないシークレットの型を作らないため、ここで足す
// （worker-configuration.d.ts の `Env` に合わさる）。設定の手順は docs/deploy.md の「管理画面の監査ログ」節
interface Env {
  /** Cloudflare Access のチームのドメイン（`<チーム名>.cloudflareaccess.com`）。操作した人の JWT を確かめる */
  ACCESS_TEAM_DOMAIN?: string;
  /** 管理画面を守る Access のアプリケーションの AUD のタグ。複数あればカンマで区切る */
  ACCESS_AUD?: string;
}

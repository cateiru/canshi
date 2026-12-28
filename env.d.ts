// `wrangler types`（`worker-configuration.d.ts`）が生成する `Env` は wrangler.toml の
// バインディング・`[vars]` だけを見ており、`wrangler secret put` や `.dev.vars` で設定する
// 値は含まない。VAPID 鍵・ログイン（OIDC）・メールの配信停止の設定（`docs/deploy.md` 参照）はそちらで
// 設定するため、ここで型を補う
interface Env {
  VAPID_SUBJECT?: string;
  NEXT_PUBLIC_VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  // ログインに使う Auth0 のテナントのドメインとアプリケーション（`src/features/auth/infrastructure/oidc.ts`）
  AUTH0_DOMAIN?: string;
  AUTH0_CLIENT_ID?: string;
  AUTH0_CLIENT_SECRET?: string;
  // メールアドレスをハッシュにするときの SALT（`src/features/auth/domain/emailHash.ts`）。
  // `users.email` を持たない以前のユーザーを `email_hash` で探すときだけ使う（#593）
  EMAIL_HASH_SALT?: string;
  // お知らせのメールの配信停止の URL（トークン）に署名する鍵
  // （`src/features/email-notifications/infrastructure/unsubscribeToken.ts`）
  EMAIL_UNSUBSCRIBE_SECRET?: string;
  // `"true"` のとき、Auth0 を通さない開発用のログインを有効にする
  // （`src/features/auth/infrastructure/developmentLogin.ts`）。Worker Previews の
  // `[previews.vars]` だけで設定し、本番には決して設定しない
  DANGEROUSLY_ENABLE_DEVELOPMENT_LOGIN?: string;
}

// CSS だけを読み込むパッケージ。型の定義が付いていない
declare module "@bprogress/core/css";

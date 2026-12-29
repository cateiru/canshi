/*
 * MCP サーバーと OAuth の認可サーバーのパス。`./authorize.ts` は Worker でしか読み込めない
 * モジュール（`@cloudflare/workers-oauth-provider`）に依存するため、パスだけを分けて置く
 */

/** MCP サーバー本体（Streamable HTTP）のパス。OAuth のアクセストークンで保護する */
export const MCP_API_ROUTE = "/mcp";

/**
 * OAuth 2.1 認可サーバーのエンドポイント。`/oauth/token`・`/oauth/register` は
 * `OAuthProvider` が、`/oauth/authorize` は `./authorize.ts` の `withMcpAuthorize` が処理する
 */
export const OAUTH_AUTHORIZE_PATH = "/oauth/authorize";
export const OAUTH_TOKEN_PATH = "/oauth/token";
export const OAUTH_REGISTER_PATH = "/oauth/register";

/**
 * 同意画面（`./McpConsentPage.tsx`）が、表示する内容（`McpConsent`）を読むパス。`/oauth/authorize` と同じクエリを付ける。
 * OAuth の仕様にはない、この画面だけのもの
 */
export const OAUTH_CONSENT_PATH = "/oauth/consent";

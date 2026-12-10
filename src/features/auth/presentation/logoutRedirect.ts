import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requestOrigin } from "@/features/shared/requestOrigin";
import { isDevelopmentLoginEnabled } from "../infrastructure/developmentLogin";
import { buildAuth0LogoutUrl, getOidcConfig } from "../infrastructure/oidc";

/**
 * この端末でログアウトしたあとの移動先。Auth0 でログインする環境では、Auth0 のセッションも終わらせてから
 * `/login` に戻す（`buildAuth0LogoutUrl`）。開発用のログインを使う環境（`next dev`・Worker Previews）では
 * Auth0 を通さないため、そのまま `/login` へ移る
 */
export async function pathAfterLogout(): Promise<string> {
  const { env } = getCloudflareContext();
  const config = getOidcConfig(env);
  if (!config || isDevelopmentLoginEnabled(env)) {
    return "/login";
  }
  return buildAuth0LogoutUrl({
    domain: config.domain,
    clientId: config.clientId,
    returnTo: `${await requestOrigin()}/login`,
  }).href;
}

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleGraphqlRequest } from "@/features/graphql/presentation/handler";

export const dynamic = "force-dynamic";

/**
 * Web の画面とスマホアプリから使う GraphQL。スキーマは `src/features/graphql/presentation/schema.ts` にまとめ、
 * ログインの確認を含めて `handleGraphqlRequest` で処理する（middleware ではセッションを確認しない）。
 * GET は、`next dev` で GraphiQL を開くときだけ使う
 */
function handler(request: Request) {
  return handleGraphqlRequest(request, getCloudflareContext().env);
}

export { handler as GET, handler as POST };

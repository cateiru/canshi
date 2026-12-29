import { McpConsentPage } from "@/presentation/mcp/McpConsentPage";
import { useSearchParams } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({
  title: "AIとの接続",
});

/** MCP の同意画面。Worker（`src/presentation/mcp/authorize.ts`）が認可リクエストを検証してから開く */
export default function AuthorizeRoute() {
  return <McpConsentPage query={useSearchParams().toString()} />;
}

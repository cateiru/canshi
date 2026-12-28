import { McpConsentPage } from "@/features/mcp/presentation/McpConsentPage";
import { useSearchParams } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({
  title: "AIとの接続",
});

/** MCP の同意画面。Worker（`src/features/mcp/presentation/authorize.ts`）が認可リクエストを検証してから開く */
export default function AuthorizeRoute() {
  return <McpConsentPage query={useSearchParams().toString()} />;
}

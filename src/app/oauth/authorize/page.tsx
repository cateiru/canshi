import type { Metadata } from "next";
import { McpConsentPage } from "@/features/mcp/presentation/McpConsentPage";

export const metadata: Metadata = {
  title: "AIとの接続",
};

type AuthorizeRouteProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** MCP の同意画面。Worker（`src/features/mcp/presentation/authorize.ts`）が認可リクエストを検証してから開く */
export default async function AuthorizeRoute({
  searchParams,
}: AuthorizeRouteProps) {
  return <McpConsentPage query={toQueryString(await searchParams)} />;
}

/** 画面を開いたときのクエリに戻す */
function toQueryString(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) {
        query.append(key, item);
      }
    }
  }
  return query.toString();
}

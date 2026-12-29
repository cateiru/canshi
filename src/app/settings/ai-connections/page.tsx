import { AiConnectionsPage } from "@/presentation/mcp/AiConnectionsPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "AIとの接続" });

export default function Page() {
  return <AiConnectionsPage />;
}

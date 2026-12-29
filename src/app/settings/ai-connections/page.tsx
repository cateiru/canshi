import { pageMeta } from "@/features/shared/pageMeta";
import { AiConnectionsPage } from "@/presentation/mcp/AiConnectionsPage";

export const meta = pageMeta({ title: "AIとの接続" });

export default function Page() {
  return <AiConnectionsPage />;
}

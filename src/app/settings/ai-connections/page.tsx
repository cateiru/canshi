import { AiConnectionsPage } from "@/features/mcp/presentation/AiConnectionsPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "AIとの接続" });

export default function Page() {
  return <AiConnectionsPage />;
}

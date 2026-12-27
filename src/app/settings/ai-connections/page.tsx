import type { Metadata } from "next";
import { AiConnectionsPage } from "@/features/mcp/presentation/AiConnectionsPage";

export const metadata: Metadata = { title: "AIとの接続" };

export default function Page() {
  return <AiConnectionsPage />;
}

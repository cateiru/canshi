import type { Metadata } from "next";
import { AiConnectionPage } from "@/features/mcp/presentation/AiConnectionPage";

type PageProps = { params: Promise<{ connectionId: string }> };

export const metadata: Metadata = { title: "AIとの接続" };

export default async function Page({ params }: PageProps) {
  const { connectionId } = await params;
  return <AiConnectionPage connectionId={connectionId} />;
}

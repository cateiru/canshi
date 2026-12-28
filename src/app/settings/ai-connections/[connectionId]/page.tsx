import { AiConnectionPage } from "@/features/mcp/presentation/AiConnectionPage";
import { pageMeta } from "@/features/shared/pageMeta";

type PageProps = { params: { connectionId: string } };

export const meta = pageMeta({ title: "AIとの接続" });

export default function Page({ params }: PageProps) {
  const { connectionId } = params;
  return <AiConnectionPage connectionId={connectionId} />;
}

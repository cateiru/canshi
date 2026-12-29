import { ApiTokenPage } from "@/presentation/api/ApiTokenPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

type PageProps = { params: { tokenId: string } };

export const meta = pageMeta({ title: "APIトークン" });

export default function Page({ params }: PageProps) {
  const { tokenId } = params;
  return <ApiTokenPage tokenId={tokenId} />;
}

import { pageMeta } from "@/features/shared/pageMeta";
import { ApiTokenPage } from "@/presentation/api/ApiTokenPage";

type PageProps = { params: { tokenId: string } };

export const meta = pageMeta({ title: "APIトークン" });

export default function Page({ params }: PageProps) {
  const { tokenId } = params;
  return <ApiTokenPage tokenId={tokenId} />;
}

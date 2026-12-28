import { ApiTokenPage } from "@/features/api/presentation/ApiTokenPage";
import { pageMeta } from "@/features/shared/pageMeta";

type PageProps = { params: { tokenId: string } };

export const meta = pageMeta({ title: "APIトークン" });

export default function Page({ params }: PageProps) {
  const { tokenId } = params;
  return <ApiTokenPage tokenId={tokenId} />;
}

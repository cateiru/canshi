import type { Metadata } from "next";
import { ApiTokenPage } from "@/features/api/presentation/ApiTokenPage";

type PageProps = { params: Promise<{ tokenId: string }> };

export const metadata: Metadata = { title: "APIトークン" };

export default async function Page({ params }: PageProps) {
  const { tokenId } = await params;
  return <ApiTokenPage tokenId={tokenId} />;
}

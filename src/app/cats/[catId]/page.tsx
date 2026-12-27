import type { Metadata } from "next";
import { CatDetailPage } from "@/features/cats/presentation/CatDetailPage";

export const metadata: Metadata = { title: "ねこ" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <CatDetailPage key={catId} catId={catId} />;
}

import type { Metadata } from "next";
import { EditCatPage } from "@/features/cats/presentation/EditCatPage";

export const metadata: Metadata = { title: "ねこを編集する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <EditCatPage key={catId} catId={catId} />;
}

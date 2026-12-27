import type { Metadata } from "next";
import { CleaningPage } from "@/features/cleaning/presentation/CleaningPage";

export const metadata: Metadata = { title: "掃除記録" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <CleaningPage key={catId} catId={catId} />;
}

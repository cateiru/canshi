import type { Metadata } from "next";
import { NewSymptomPage } from "@/features/symptoms/presentation/NewSymptomPage";

export const metadata: Metadata = { title: "症状を記録する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewSymptomPage key={catId} catId={catId} />;
}

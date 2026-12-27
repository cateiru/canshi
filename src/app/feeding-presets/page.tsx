import type { Metadata } from "next";
import { FeedingPresetsPage } from "@/features/feeding-presets/presentation/FeedingPresetsPage";

export const metadata: Metadata = { title: "ごはんプリセット一覧" };

type PageProps = {
  searchParams: Promise<{ householdId?: string | string[] }>;
};

export default async function Page({ searchParams }: PageProps) {
  const { householdId } = await searchParams;
  return <FeedingPresetsPage householdId={householdId} />;
}

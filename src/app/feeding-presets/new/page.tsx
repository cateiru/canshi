import type { Metadata } from "next";
import { NewFeedingPresetPage } from "@/features/feeding-presets/presentation/NewFeedingPresetPage";

export const metadata: Metadata = { title: "ごはんプリセットを登録する" };

type PageProps = {
  searchParams: Promise<{ householdId?: string | string[] }>;
};

export default async function Page({ searchParams }: PageProps) {
  const { householdId } = await searchParams;
  return <NewFeedingPresetPage householdId={householdId} />;
}

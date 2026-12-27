import type { Metadata } from "next";
import { EditFeedingPresetPage } from "@/features/feeding-presets/presentation/EditFeedingPresetPage";

export const metadata: Metadata = { title: "ごはんプリセットを編集する" };

type PageProps = { params: Promise<{ presetId: string }> };

export default async function Page({ params }: PageProps) {
  const { presetId } = await params;
  return <EditFeedingPresetPage presetId={presetId} />;
}

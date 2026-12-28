import { EditFeedingPresetPage } from "@/features/feeding-presets/presentation/EditFeedingPresetPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ごはんプリセットを編集する" });

type PageProps = { params: { presetId: string } };

export default function Page({ params }: PageProps) {
  const { presetId } = params;
  return <EditFeedingPresetPage presetId={presetId} />;
}

import { pageMeta } from "@/features/shared/pageMeta";
import { EditFeedingPresetPage } from "@/presentation/feeding-presets/EditFeedingPresetPage";

export const meta = pageMeta({ title: "ごはんプリセットを編集する" });

type PageProps = { params: { presetId: string } };

export default function Page({ params }: PageProps) {
  const { presetId } = params;
  return <EditFeedingPresetPage presetId={presetId} />;
}

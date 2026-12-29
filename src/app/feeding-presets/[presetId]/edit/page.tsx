import { EditFeedingPresetPage } from "@/presentation/feeding-presets/EditFeedingPresetPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ごはんプリセットを編集する" });

type PageProps = { params: { presetId: string } };

export default function Page({ params }: PageProps) {
  const { presetId } = params;
  return <EditFeedingPresetPage presetId={presetId} />;
}

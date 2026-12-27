import { useSearchParamsRecord } from "@/features/navigation/router";
import { listReleaseNotes } from "@/features/release-notes/data";
import { ReleaseNotesView } from "@/features/release-notes/ReleaseNotesView";
import { pageMeta } from "@/features/shared/pageMeta";
import { parsePageParam } from "@/features/shared/pagination";

export const meta = pageMeta({
  title: "更新情報",
});

export default function ReleaseNotesPage() {
  const { page } = useSearchParamsRecord();
  return (
    <ReleaseNotesView
      notes={listReleaseNotes()}
      page={parsePageParam(page)}
      basePath="/release-notes"
    />
  );
}

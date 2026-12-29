import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { listReleaseNotes } from "@/presentation/release-notes/data";
import { ReleaseNotesView } from "@/presentation/release-notes/ReleaseNotesView";
import { pageMeta } from "@/presentation/shared/pageMeta";
import { parsePageParam } from "@/shared/pagination";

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

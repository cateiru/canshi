import { sortReleaseNotes } from "@/presentation/release-notes/data";
import { ReleaseNotesView } from "@/presentation/release-notes/ReleaseNotesView";
import { releaseNotesSchema } from "@/presentation/release-notes/schema";
import fixture from "./release-notes.fixture.json";

/**
 * 更新情報ページ（`/release-notes`）を、固定のダミーデータで表示する開発用ページ。
 * 本物の `release-notes.json` は変更のたびに追記されるため、VRT（e2e/app/vrt.spec.ts）では
 * こちらを撮って、リリースノートの追記で差分が出ないようにする。本番では表示しない（`src/app/dev/layout.tsx`）
 */
export default function ReleaseNotesDevPage() {
  return (
    <ReleaseNotesView
      notes={sortReleaseNotes(releaseNotesSchema.parse(fixture))}
      basePath="/dev/release-notes"
    />
  );
}

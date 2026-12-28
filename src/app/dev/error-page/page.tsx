import { ServerErrorView } from "@/features/shared/ErrorView/ServerErrorView";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({
  title: "エラーページ",
});

/**
 * 予期しないエラーのページ（`src/app/PageBoundary.tsx`）の見た目を、エラーを起こさずに確認する開発用ページ。
 * 本番では表示しない（`src/app/dev/layout.tsx`）
 */
export default function ErrorPageDevPage() {
  return <ServerErrorView />;
}

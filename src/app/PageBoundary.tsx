import { Outlet, useRouteError } from "react-router";
import { NotFoundError } from "@/presentation/navigation/NotFoundError";
import { ServerErrorView } from "@/presentation/shared/ErrorView/ServerErrorView";
import { PageTitle } from "@/presentation/shared/PageTitle";
import NotFoundPage from "./not-found";

/** すべてのページの親（`./routes.ts`）。ページの表示中のエラーを受け持ち、ヘッダー・フッターは残す */
export default function PageBoundary() {
  return <Outlet />;
}

/** ページの表示中に、`notFound()` を呼んだとき（見られない猫・記録など）と、予期しないエラーが起きたときの表示 */
export function ErrorBoundary() {
  if (useRouteError() instanceof NotFoundError) {
    return (
      <>
        <PageTitle>ページが見つかりません</PageTitle>
        <NotFoundPage />
      </>
    );
  }
  return (
    <>
      <PageTitle>エラーが発生しました</PageTitle>
      <ServerErrorView />
    </>
  );
}

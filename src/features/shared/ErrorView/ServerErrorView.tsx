import { getButtonClassName } from "@canshi/shared/ui/buttonStyles";
import { Button, ErrorView } from "@/components/ui";

/**
 * 404 以外の予期しないエラーで表示する中身（`src/app/PageBoundary.tsx`・`AppErrorBoundary`）。
 * どの画面で起きたかによらず、再読み込みとトップページへの導線を出す
 */
export function ServerErrorView() {
  return (
    <ErrorView
      code="500"
      title="エラーが発生しました"
      description={
        <>
          ページを表示できませんでした。
          <br />
          時間をおいて、もう一度お試しください。
        </>
      }
      actions={
        <>
          <Button variant="primary" onPress={() => window.location.reload()}>
            もう一度読み込む
          </Button>
          {/* 画面の状態が壊れているかもしれないため、`Link` ではなく通常のリンクで、ページごと読み直す */}
          <a href="/" className={getButtonClassName("secondary")}>
            トップページへ戻る
          </a>
        </>
      }
    />
  );
}

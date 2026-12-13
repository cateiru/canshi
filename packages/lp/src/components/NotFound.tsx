import { ButtonLink, ErrorView } from "@canshi/shared/ui";
import { appUrl } from "../site";

/**
 * 404 のページの中身。メインアプリの 404 のページ（src/app/not-found.tsx）と同じイラスト・文言にし、
 * LP のトップと、アプリへの導線を置く。ErrorView が `<main>` を描く
 */
export function NotFound() {
  return (
    <ErrorView
      code="404"
      title="ページが見つかりません"
      description="URL が間違っているか、ページが移動・削除された可能性があります。"
      actions={
        <>
          <ButtonLink href="/" variant="primary">
            トップページへ戻る
          </ButtonLink>
          <ButtonLink href={appUrl("/")} variant="secondary">
            CANSHI を開く
          </ButtonLink>
        </>
      }
    />
  );
}

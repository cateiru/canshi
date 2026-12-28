import type { LinkProps } from "@canshi/shared/ui";
import type { MouseEvent } from "react";
import { Link as RouterLink } from "react-router";
import { useAppNavigate } from "./useAppNavigate";

/** ページを移動するリンク。`./router` と同じ理由で、`react-router` の代わりにここから import する */
export function Link({
  href,
  replace,
  transitionTypes,
  onClick,
  ...props
}: LinkProps) {
  const navigate = useAppNavigate();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || !isPageMove(event, event.currentTarget)) {
      return;
    }
    // 移り方の種類を付けるため、React Router に任せずに自分で移る
    event.preventDefault();
    navigate(href, {
      // 同じ URL へのリンクは、ブラウザのリンクと同じく履歴を増やさない
      replace: replace ?? event.currentTarget.href === window.location.href,
      transitionTypes,
    });
  }

  return (
    <RouterLink
      to={href}
      replace={replace}
      onClick={handleClick}
      // 移る先の画面の JavaScript を、リンクが見えたときに読んでおく。画面のデータは読まない
      prefetch="viewport"
      {...props}
    />
  );
}

/** このタブで、アプリの中のページへ移るクリックか。新しいタブで開く操作・ダウンロード・ほかのサイトは、ブラウザに任せる */
function isPageMove(event: MouseEvent, anchor: HTMLAnchorElement) {
  return (
    event.button === 0 &&
    !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) &&
    (anchor.target === "" || anchor.target === "_self") &&
    !anchor.hasAttribute("download") &&
    anchor.origin === window.location.origin
  );
}

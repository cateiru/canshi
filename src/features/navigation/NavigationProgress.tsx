import { BProgress } from "@bprogress/core";
import "@bprogress/core/css";
import { useEffect } from "react";
import "./NavigationProgress.css";
import { isPageLinkClick } from "./progress";
import { usePathname, useSearchParams } from "./router";

/**
 * アプリ内のリンクで別のページへ移るあいだ、画面の上端に進み具合のバーを表示する。
 * リンクのクリックで始まり、遷移先の位置（pathname・search）に変わったら終わる。
 * React も document で click を受けており、先に登録した React の capture のハンドラ
 * （カレンダーのスワイプ後のクリックの取り消しなど）の後に実行されるため、取り消されたクリックを見分けられる
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    BProgress.configure({ showSpinner: false });
    const handleClick = (event: MouseEvent) => {
      if (isPageLinkClick(event, window.location.href)) {
        BProgress.start();
      }
    };
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname と searchParams は位置が変わったことを検知するためだけに使う
  useEffect(() => {
    BProgress.done();
  }, [pathname, searchParams]);

  return null;
}

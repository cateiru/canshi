"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, ViewTransition } from "react";
import { pageTransitionName, pageTransitionUpdate } from "./pageCrossfade";

/**
 * 別のページ（pathname が違うページ）へ移ったときに、前のページから移った先のページへクロスフェードする。
 * 同じページの中の変化ではフェードしない（./pageCrossfade.ts の pageTransitionUpdate）。
 * 名前はページごとに変え、前のページと移った先のページを別々に撮る（./pageCrossfade.ts の pageTransitionName）。
 * ブラウザの戻る・進むでは、React が ViewTransition を動かさないためフェードしない。
 * 子には要素を 1 つだけ渡す（ViewTransition は直下の要素ごとに名前を付けるため）
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // 最後に画面へ反映した pathname。書き換えるのは画面へ反映した後（effect）だけなので、遷移を描画しているあいだは
  // 前のページのままで、描画をやり直しても変わらない。描画している pathname と比べて、別のページへ移るかを見分ける
  const committedPathname = useRef(pathname);
  useEffect(() => {
    committedPathname.current = pathname;
  }, [pathname]);

  return (
    <ViewTransition
      name={pageTransitionName(pathname)}
      update={pageTransitionUpdate(committedPathname.current, pathname)}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}

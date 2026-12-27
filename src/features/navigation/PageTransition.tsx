"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState, ViewTransition } from "react";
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
  // 前のページのままで、描画している pathname と比べると、別のページへ移るかを見分けられる。
  // state にして描き直し、フェードの指定を外す。残したままだと、移った先のページでフォームを送ったときなど、
  // 中の表示が変わるたびにページ全体がフェードし、そのあいだの操作を受け付けない
  const [committedPathname, setCommittedPathname] = useState(pathname);
  useEffect(() => {
    setCommittedPathname(pathname);
  }, [pathname]);

  return (
    <ViewTransition
      name={pageTransitionName(pathname)}
      update={pageTransitionUpdate(committedPathname, pathname)}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}

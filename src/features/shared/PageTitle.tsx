"use client";

import { useLayoutEffect } from "react";

/**
 * ブラウザで読んだデータ（猫の名前など）を title に入れる。読み終わるまでは、ページの `metadata` の
 * title を表示する。「 | CANSHI」はここで付ける。
 *
 * ほかのページから移ってきたときは、この部品より後に Next.js が `metadata` の title を入れることがある。
 * そのため、表示しているあいだは title の変化を見て入れ直す
 */
export function PageTitle({ children: title }: { children: string }) {
  useLayoutEffect(() => {
    const fullTitle = `${title} | CANSHI`;
    const apply = () => {
      if (document.title !== fullTitle) {
        document.title = fullTitle;
      }
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    // 次のページの title を上書きしないよう、画面から外れるのと同時に止める（変化の通知は外れた後に届く）
    return () => observer.disconnect();
  }, [title]);
  return null;
}

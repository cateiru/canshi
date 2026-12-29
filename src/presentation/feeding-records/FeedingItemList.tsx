import { type ReactNode, type Ref, useState } from "react";
import styles from "./FeedingItemList.module.css";

/** ごはん記録・プリセットのフォームで、商品のカードを縦に並べる */
export function FeedingItemList({ children }: { children: ReactNode }) {
  return <div className={styles.list}>{children}</div>;
}

type FeedingItemSlotProps = {
  /** 「商品を追加する」で足した商品か。足されたことがわかるよう、下へ広げながら出す */
  isAdded?: boolean;
  /** 商品のカード（1 つの要素） */
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

/** 商品のカードを 1 つ置く枠。`FeedingItemList` の直下に並べる */
export function FeedingItemSlot({
  isAdded = false,
  children,
  ref,
}: FeedingItemSlotProps) {
  // 並べ替えると要素が置き直され、CSS のアニメーションが最初からやり直されるため、出し終えたら外す
  const [isOpening, setIsOpening] = useState(isAdded);
  return (
    <div
      ref={ref}
      className={styles.slot}
      data-added={isOpening ? "true" : undefined}
      onAnimationEnd={({ target, currentTarget }) => {
        // 最後に終わるのは、カードが浮かび上がる動き
        if (target === currentTarget.firstElementChild?.firstElementChild) {
          setIsOpening(false);
        }
      }}
    >
      <div className={styles.slotInner}>{children}</div>
    </div>
  );
}

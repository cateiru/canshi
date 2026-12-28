import type { ReactNode } from "react";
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
};

/** 商品のカードを 1 つ置く枠。`FeedingItemList` の直下に並べる */
export function FeedingItemSlot({ isAdded, children }: FeedingItemSlotProps) {
  return (
    <div className={styles.slot} data-added={isAdded ? "true" : undefined}>
      <div className={styles.slotInner}>{children}</div>
    </div>
  );
}

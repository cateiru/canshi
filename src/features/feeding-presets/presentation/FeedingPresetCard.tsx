import type { ReactNode } from "react";
import { Badge } from "@/components/ui";
import {
  FEEDING_MODE_LABEL,
  GIVEN_AMOUNT_LEVEL_LABEL,
} from "@/features/feeding-records/domain/labels";
import { FoodProductImage } from "@/features/food-products/presentation/FoodProductImage";
import styles from "./FeedingPresetCard.module.css";
import type { FeedingPresetView } from "./feedingPresetView";

type FeedingPresetCardProps = {
  preset: FeedingPresetView;
  /** カードの左に、縦に並べて置くもの。並べ替えの持ち手とボタン */
  controls?: ReactNode;
  /** カードの下に置くボタン */
  actions?: ReactNode;
  /** 並べ替えのためにつかんでいるか。ほかのカードの上に浮かせて見せる */
  isDragging?: boolean;
};

/** ごはんのプリセット 1 件の、名前・記録方法・商品と量 */
export function FeedingPresetCard({
  preset,
  controls,
  actions,
  isDragging = false,
}: FeedingPresetCardProps) {
  return (
    <article
      className={styles.preset}
      aria-label={preset.name}
      data-dragging={isDragging || undefined}
    >
      {controls ? <div className={styles.controls}>{controls}</div> : null}
      <div className={styles.body}>
        <div className={styles.header}>
          <h2 className={styles.name}>{preset.name}</h2>
          {preset.mode === "approximate" ? (
            <Badge color="info">{FEEDING_MODE_LABEL[preset.mode]}</Badge>
          ) : null}
        </div>
        <dl className={styles.details}>
          {preset.items.map((item) => (
            <div key={item.key} className={styles.product}>
              <dt className={styles.productName}>
                <FoodProductImage
                  name={item.foodProductName}
                  thumbnailUrl={item.thumbnailUrl}
                />
                <span>{item.foodProductName}</span>
              </dt>
              <dd>
                {preset.mode === "approximate" ? (
                  <>
                    {item.givenAmountLevel
                      ? GIVEN_AMOUNT_LEVEL_LABEL[item.givenAmountLevel]
                      : "-"}
                    {item.baseAmount == null ? null : (
                      <span>
                        （基準量 {item.baseAmount}
                        {item.amountUnit}）
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    {item.givenAmountG}
                    <span>{item.amountUnit}</span>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </article>
  );
}

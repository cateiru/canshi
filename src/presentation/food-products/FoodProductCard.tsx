import type { ReactNode } from "react";
import type { FoodProduct } from "@/db/schema";
import {
  formatFoodProductTarget,
  kcalPer100Unit,
  NUTRITION_TYPE_LABEL,
  packageAmountParts,
  TEXTURE_TYPE_LABEL,
} from "@/domain/food-products/labels";
import styles from "./FoodProductCard.module.css";
import { FoodProductImage } from "./FoodProductImage";

type FoodProductCardProps = {
  foodProduct: Pick<
    FoodProduct,
    | "name"
    | "manufacturer"
    | "amountUnit"
    | "kcalPer100g"
    | "packageAmountG"
    | "packageUnit"
    | "nutritionType"
    | "textureType"
    | "lifeStages"
    | "targetBreed"
  >;
  /** 商品画像（サムネイル）の URL。未登録なら省略する */
  thumbnailUrl?: string;
  /** カードの右上に並べるボタン（編集・削除など） */
  actions: ReactNode;
  className?: string;
};

/** ごはん商品 1 件のカード */
export function FoodProductCard({
  foodProduct,
  thumbnailUrl,
  actions,
  className,
}: FoodProductCardProps) {
  const target = formatFoodProductTarget(foodProduct);
  const packageAmount = packageAmountParts(
    foodProduct.packageAmountG,
    foodProduct.amountUnit,
  );
  return (
    <article
      className={[styles.card, className].filter(Boolean).join(" ")}
      aria-label={foodProduct.name}
    >
      <div className={styles.header}>
        <FoodProductImage name={foodProduct.name} thumbnailUrl={thumbnailUrl} />
        <div className={styles.name}>
          <h2 className={styles.title}>{foodProduct.name}</h2>
          {foodProduct.manufacturer ? (
            <p className={styles.manufacturer}>{foodProduct.manufacturer}</p>
          ) : null}
        </div>
        <div className={styles.actions}>{actions}</div>
      </div>
      <p className={styles.category}>
        {NUTRITION_TYPE_LABEL[foodProduct.nutritionType]} ・{" "}
        {TEXTURE_TYPE_LABEL[foodProduct.textureType]}
      </p>
      {target ? <p className={styles.target}>対象：{target}</p> : null}
      <dl className={styles.summary}>
        <div>
          <dt>カロリー</dt>
          <dd>
            {foodProduct.kcalPer100g}
            <span>{kcalPer100Unit(foodProduct.amountUnit)}</span>
          </dd>
        </div>
        <div>
          <dt>内容量</dt>
          <dd>
            {packageAmount.value}
            <span>
              {packageAmount.unit}
              {foodProduct.packageUnit ? `/${foodProduct.packageUnit}` : null}
            </span>
          </dd>
        </div>
      </dl>
    </article>
  );
}

import type { FoodProduct } from "@/db/schema";
import {
  type FormValues,
  toOptionalValue,
} from "@/features/external-access/presentation/operations/formValues";

/** 商品の今の値を、フォームの値に直す。編集で省略された項目を、今の値のままにするのに使う */
export function toFoodProductFormValues(product: FoodProduct): FormValues {
  return {
    name: product.name,
    manufacturer: toOptionalValue(product.manufacturer),
    amountUnit: product.amountUnit,
    kcalPer100g: product.kcalPer100g,
    packageAmountG: product.packageAmountG,
    packageUnit: toOptionalValue(product.packageUnit),
    nutritionType: product.nutritionType,
    textureType: product.textureType,
    lifeStages: product.lifeStages,
    targetBreed: toOptionalValue(product.targetBreed),
  };
}

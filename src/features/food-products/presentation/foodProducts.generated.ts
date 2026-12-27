import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** 量の単位。G=フードなど重さで量る商品、ML=スープ・ミルクなど液体の商品。商品のカロリー・内容量と、記録・プリセットの量はこの単位になる */
export type FoodAmountUnit =
  | 'G'
  | 'ML';

/** 対象のねこ。KITTEN=キトン、ADULT=成猫、SENIOR=シニア、CARE=療養 */
export type FoodLifeStage =
  | 'ADULT'
  | 'CARE'
  | 'KITTEN'
  | 'SENIOR';

/** COMPLETE=総合栄養食、GENERAL=一般食 */
export type FoodNutritionType =
  | 'COMPLETE'
  | 'GENERAL';

export type FoodTextureType =
  | 'DRY'
  | 'SOUP'
  | 'WET';

export type MediaKind =
  | 'IMAGE'
  | 'VIDEO';

export type FoodProductArchivePageQueryVariables = Exact<{ [key: string]: never; }>;


export type FoodProductArchivePageQuery = { households: Array<{ id: string, name: string, foodProducts: Array<{ id: string, name: string, manufacturer: string | null, amountUnit: FoodAmountUnit, kcalPer100g: number, packageAmountG: number, packageUnit: string | null, nutritionType: FoodNutritionType, textureType: FoodTextureType, lifeStages: Array<FoodLifeStage>, targetBreed: string | null, image: { id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null } | null }> }> };

export type FoodProductHouseholdsQueryVariables = Exact<{ [key: string]: never; }>;


export type FoodProductHouseholdsQuery = { households: Array<{ id: string, name: string }> };

export type RestoreFoodProductMutationVariables = Exact<{
  id: string;
}>;


export type RestoreFoodProductMutation = { restoreFoodProduct: { foodProduct: { id: string, archivedAt: string | null } } };

export type FoodProductFieldsFragment = { id: string, name: string, manufacturer: string | null, amountUnit: FoodAmountUnit, kcalPer100g: number, packageAmountG: number, packageUnit: string | null, nutritionType: FoodNutritionType, textureType: FoodTextureType, lifeStages: Array<FoodLifeStage>, targetBreed: string | null, image: { id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null } | null };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}
export const FoodProductFieldsFragmentDoc = new TypedDocumentString(`
    fragment FoodProductFields on FoodProduct {
  id
  name
  manufacturer
  amountUnit
  kcalPer100g
  packageAmountG
  packageUnit
  nutritionType
  textureType
  lifeStages
  targetBreed
  image {
    ...MediaAssetFields
  }
}
    fragment MediaAssetFields on MediaAsset {
  id
  kind
  mimeType
  url
  thumbnailUrl
  width
  height
}`, {"fragmentName":"FoodProductFields"}) as unknown as TypedDocumentString<FoodProductFieldsFragment, unknown>;
export const FoodProductArchivePageDocument = new TypedDocumentString(`
    query FoodProductArchivePage {
  households {
    id
    name
    foodProducts(isArchived: true) {
      ...FoodProductFields
    }
  }
}
    fragment FoodProductFields on FoodProduct {
  id
  name
  manufacturer
  amountUnit
  kcalPer100g
  packageAmountG
  packageUnit
  nutritionType
  textureType
  lifeStages
  targetBreed
  image {
    ...MediaAssetFields
  }
}
fragment MediaAssetFields on MediaAsset {
  id
  kind
  mimeType
  url
  thumbnailUrl
  width
  height
}`) as unknown as TypedDocumentString<FoodProductArchivePageQuery, FoodProductArchivePageQueryVariables>;
export const FoodProductHouseholdsDocument = new TypedDocumentString(`
    query FoodProductHouseholds {
  households {
    id
    name
  }
}
    `) as unknown as TypedDocumentString<FoodProductHouseholdsQuery, FoodProductHouseholdsQueryVariables>;
export const RestoreFoodProductDocument = new TypedDocumentString(`
    mutation RestoreFoodProduct($id: ID!) {
  restoreFoodProduct(id: $id) {
    foodProduct {
      id
      archivedAt
    }
  }
}
    `) as unknown as TypedDocumentString<RestoreFoodProductMutation, RestoreFoodProductMutationVariables>;
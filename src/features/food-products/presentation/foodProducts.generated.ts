import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateFoodProductInput = {
  /** 省略すると G */
  amountUnit?: FoodAmountUnit | null | undefined;
  /** 商品を管理する家。登録した後は変えられない */
  householdId: string;
  /** 商品の画像。先にアップロードした下書きの ID（POST /api/media/uploads の応答の ID） */
  imageId?: string | null | undefined;
  /** 100g（amountUnit が ML なら 100ml）あたりのカロリー。0 より大きい値 */
  kcalPer100g: number;
  lifeStages?: Array<FoodLifeStage> | null | undefined;
  /** 50 文字以内 */
  manufacturer?: string | null | undefined;
  /** 100 文字以内 */
  name: string;
  nutritionType: FoodNutritionType;
  /** 内容量（amountUnit の単位）。0 より大きい値 */
  packageAmountG: number;
  /** 内容量の単位（「本」「袋」など）。10 文字以内。1 本 14g なら packageAmountG を 14、packageUnit を「本」にする */
  packageUnit?: string | null | undefined;
  /** 50 文字以内 */
  targetBreed?: string | null | undefined;
  textureType: FoodTextureType;
};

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

export type FoodProductUsage =
  | 'FEEDING_PRESET'
  | 'FEEDING_RECORD';

export type FoodTextureType =
  | 'DRY'
  | 'SOUP'
  | 'WET';

export type MediaKind =
  | 'IMAGE'
  | 'VIDEO';

/** 省略した項目は変えない。null を指定すると空にする（空にできる項目だけ） */
export type UpdateFoodProductInput = {
  amountUnit?: FoodAmountUnit | null | undefined;
  /** 商品の画像。先にアップロードした下書きの ID（POST /api/media/uploads の応答の ID）。null を指定すると画像を外す */
  imageId?: string | null | undefined;
  /** 100g（amountUnit が ML なら 100ml）あたりのカロリー。0 より大きい値 */
  kcalPer100g?: number | null | undefined;
  lifeStages?: Array<FoodLifeStage> | null | undefined;
  /** 50 文字以内 */
  manufacturer?: string | null | undefined;
  /** 100 文字以内 */
  name?: string | null | undefined;
  nutritionType?: FoodNutritionType | null | undefined;
  /** 内容量（amountUnit の単位）。0 より大きい値 */
  packageAmountG?: number | null | undefined;
  /** 内容量の単位（「本」「袋」など）。10 文字以内。1 本 14g なら packageAmountG を 14、packageUnit を「本」にする */
  packageUnit?: string | null | undefined;
  /** 50 文字以内 */
  targetBreed?: string | null | undefined;
  textureType?: FoodTextureType | null | undefined;
};

export type FoodProductsPageQueryVariables = Exact<{ [key: string]: never; }>;


export type FoodProductsPageQuery = { households: Array<{ id: string, name: string, foodProducts: Array<{ usedIn: Array<FoodProductUsage>, id: string, name: string, manufacturer: string | null, amountUnit: FoodAmountUnit, kcalPer100g: number, packageAmountG: number, packageUnit: string | null, nutritionType: FoodNutritionType, textureType: FoodTextureType, lifeStages: Array<FoodLifeStage>, targetBreed: string | null, image: { id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null } | null }>, archivedFoodProducts: Array<{ id: string }> }> };

export type FoodProductArchivePageQueryVariables = Exact<{ [key: string]: never; }>;


export type FoodProductArchivePageQuery = { households: Array<{ id: string, name: string, foodProducts: Array<{ id: string, name: string, manufacturer: string | null, amountUnit: FoodAmountUnit, kcalPer100g: number, packageAmountG: number, packageUnit: string | null, nutritionType: FoodNutritionType, textureType: FoodTextureType, lifeStages: Array<FoodLifeStage>, targetBreed: string | null, image: { id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null } | null }> }> };

export type FoodProductHouseholdsQueryVariables = Exact<{ [key: string]: never; }>;


export type FoodProductHouseholdsQuery = { households: Array<{ id: string, name: string }> };

export type EditFoodProductPageQueryVariables = Exact<{
  id: string;
}>;


export type EditFoodProductPageQuery = { foodProduct: { archivedAt: string | null, id: string, name: string, manufacturer: string | null, amountUnit: FoodAmountUnit, kcalPer100g: number, packageAmountG: number, packageUnit: string | null, nutritionType: FoodNutritionType, textureType: FoodTextureType, lifeStages: Array<FoodLifeStage>, targetBreed: string | null, image: { id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null } | null } | null };

export type CreateFoodProductMutationVariables = Exact<{
  input: CreateFoodProductInput;
}>;


export type CreateFoodProductMutation = { createFoodProduct: { foodProduct: { id: string }, mediaError: { message: string } | null } };

export type UpdateFoodProductMutationVariables = Exact<{
  id: string;
  input: UpdateFoodProductInput;
}>;


export type UpdateFoodProductMutation = { updateFoodProduct: { foodProduct: { id: string, name: string, manufacturer: string | null, amountUnit: FoodAmountUnit, kcalPer100g: number, packageAmountG: number, packageUnit: string | null, nutritionType: FoodNutritionType, textureType: FoodTextureType, lifeStages: Array<FoodLifeStage>, targetBreed: string | null, image: { id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null } | null }, mediaError: { message: string } | null } };

export type DeleteFoodProductMutationVariables = Exact<{
  id: string;
}>;


export type DeleteFoodProductMutation = { deleteFoodProduct: string };

export type ArchiveFoodProductMutationVariables = Exact<{
  id: string;
}>;


export type ArchiveFoodProductMutation = { archiveFoodProduct: { foodProduct: { id: string, archivedAt: string | null } } };

export type RestoreFoodProductMutationVariables = Exact<{
  id: string;
}>;


export type RestoreFoodProductMutation = { restoreFoodProduct: { foodProduct: { id: string, archivedAt: string | null } } };

export type FoodProductOptionFieldsFragment = { id: string, name: string, amountUnit: FoodAmountUnit, packageAmountG: number, packageUnit: string | null, archivedAt: string | null, image: { id: string, thumbnailUrl: string | null } | null };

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
export const FoodProductOptionFieldsFragmentDoc = new TypedDocumentString(`
    fragment FoodProductOptionFields on FoodProduct {
  id
  name
  amountUnit
  packageAmountG
  packageUnit
  archivedAt
  image {
    id
    thumbnailUrl
  }
}
    `, {"fragmentName":"FoodProductOptionFields"}) as unknown as TypedDocumentString<FoodProductOptionFieldsFragment, unknown>;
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
export const FoodProductsPageDocument = new TypedDocumentString(`
    query FoodProductsPage {
  households {
    id
    name
    foodProducts {
      ...FoodProductFields
      usedIn
    }
    archivedFoodProducts: foodProducts(isArchived: true) {
      id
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
}`) as unknown as TypedDocumentString<FoodProductsPageQuery, FoodProductsPageQueryVariables>;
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
export const EditFoodProductPageDocument = new TypedDocumentString(`
    query EditFoodProductPage($id: ID!) {
  foodProduct(id: $id) {
    ...FoodProductFields
    archivedAt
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
}`) as unknown as TypedDocumentString<EditFoodProductPageQuery, EditFoodProductPageQueryVariables>;
export const CreateFoodProductDocument = new TypedDocumentString(`
    mutation CreateFoodProduct($input: CreateFoodProductInput!) {
  createFoodProduct(input: $input) {
    foodProduct {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<CreateFoodProductMutation, CreateFoodProductMutationVariables>;
export const UpdateFoodProductDocument = new TypedDocumentString(`
    mutation UpdateFoodProduct($id: ID!, $input: UpdateFoodProductInput!) {
  updateFoodProduct(id: $id, input: $input) {
    foodProduct {
      ...FoodProductFields
    }
    mediaError {
      message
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
}`) as unknown as TypedDocumentString<UpdateFoodProductMutation, UpdateFoodProductMutationVariables>;
export const DeleteFoodProductDocument = new TypedDocumentString(`
    mutation DeleteFoodProduct($id: ID!) {
  deleteFoodProduct(id: $id)
}
    `) as unknown as TypedDocumentString<DeleteFoodProductMutation, DeleteFoodProductMutationVariables>;
export const ArchiveFoodProductDocument = new TypedDocumentString(`
    mutation ArchiveFoodProduct($id: ID!) {
  archiveFoodProduct(id: $id) {
    foodProduct {
      id
      archivedAt
    }
  }
}
    `) as unknown as TypedDocumentString<ArchiveFoodProductMutation, ArchiveFoodProductMutationVariables>;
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
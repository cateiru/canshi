import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type AddCatalogFoodProductInput = {
  /** 追加する家 */
  householdId: string;
  /** 選んだ内容量の候補（CatalogFoodProduct.packageSizes）の amountG */
  packageAmountG: number;
  /** 選んだ内容量の候補の unit。null なら省略してよい */
  packageUnit?: string | null | undefined;
};

/** 省略した条件では絞り込まない */
export type CatalogFoodProductFilter = {
  /** 商品名・メーカー名・別の呼び方のどれかに含まれる語。空白で区切ると、すべての語を含む商品に絞る */
  keyword?: string | null | undefined;
  lifeStage?: FoodLifeStage | null | undefined;
  /** メーカー名に含まれる文字 */
  manufacturer?: string | null | undefined;
  nutritionType?: FoodNutritionType | null | undefined;
  /** 対象の猫種（完全に一致） */
  targetBreed?: string | null | undefined;
  textureType?: FoodTextureType | null | undefined;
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

export type FoodTextureType =
  | 'DRY'
  | 'SOUP'
  | 'WET';

export type SearchFoodProductsPageQueryVariables = Exact<{
  filter: CatalogFoodProductFilter;
}>;


export type SearchFoodProductsPageQuery = { households: Array<{ id: string, name: string }>, searchCatalogFoodProducts: { hasMore: boolean, items: Array<{ id: string, name: string, manufacturer: string | null, amountUnit: FoodAmountUnit, kcalPer100g: number, nutritionType: FoodNutritionType, textureType: FoodTextureType, lifeStages: Array<FoodLifeStage>, targetBreed: string | null, packageSizes: Array<{ amountG: number, unit: string | null }>, image: { id: string, url: string, thumbnailUrl: string | null } | null, addedFoodProducts: Array<{ id: string, archivedAt: string | null, household: { id: string } }> }> } };

export type AddCatalogFoodProductMutationVariables = Exact<{
  id: string;
  input: AddCatalogFoodProductInput;
}>;


export type AddCatalogFoodProductMutation = { addCatalogFoodProduct: { foodProduct: { id: string }, mediaError: { message: string } | null } };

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

export const SearchFoodProductsPageDocument = new TypedDocumentString(`
    query SearchFoodProductsPage($filter: CatalogFoodProductFilter!) {
  households {
    id
    name
  }
  searchCatalogFoodProducts(filter: $filter) {
    hasMore
    items {
      id
      name
      manufacturer
      amountUnit
      kcalPer100g
      nutritionType
      textureType
      lifeStages
      targetBreed
      packageSizes {
        amountG
        unit
      }
      image {
        id
        url
        thumbnailUrl
      }
      addedFoodProducts {
        id
        archivedAt
        household {
          id
        }
      }
    }
  }
}
    `) as unknown as TypedDocumentString<SearchFoodProductsPageQuery, SearchFoodProductsPageQueryVariables>;
export const AddCatalogFoodProductDocument = new TypedDocumentString(`
    mutation AddCatalogFoodProduct($id: ID!, $input: AddCatalogFoodProductInput!) {
  addCatalogFoodProduct(id: $id, input: $input) {
    foodProduct {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<AddCatalogFoodProductMutation, AddCatalogFoodProductMutationVariables>;
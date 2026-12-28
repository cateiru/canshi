import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateFeedingPresetInput = {
  /** あいまいモードの、与えた量の増減率（%）。LESS は基準量からこの割合だけ少なく、MORE は多くする。0〜100。省略すると 5 */
  givenAmountRate?: number | null | undefined;
  /** プリセットを管理する家。登録した後は変えられない */
  householdId: string;
  /** 商品と与える量。1 つ以上 */
  items: Array<FeedingPresetItemInput>;
  /** あいまいモードの、残した量の増減率（%）。LITTLE は与えた量のこの割合を残し、MOST はこの割合だけ食べたとする。0〜50。省略すると 5 */
  leftoverRate?: number | null | undefined;
  mode: FeedingMode;
  /** 100 文字以内 */
  name: string;
};

/** 量の記録のしかた。STRICT=厳格モード（量った量を記録する）、APPROXIMATE=あいまいモード（量を段階で記録し、商品ごとの基準量と増減率から推定する） */
export type FeedingMode =
  | 'APPROXIMATE'
  | 'STRICT';

/** 商品ごとの与える量。厳格モードでは givenAmountG が、あいまいモードでは givenAmountLevel・baseAmount が要る */
export type FeedingPresetItemInput = {
  /** あいまいモードの基準量。与えた量の「普通」にあたる量（商品の amountUnit の単位） */
  baseAmount?: number | null | undefined;
  /** プリセットの家の商品。保管庫の商品は選べない */
  foodProductId: string;
  /** 与える量（商品の amountUnit の単位） */
  givenAmountG?: number | null | undefined;
  givenAmountLevel?: GivenAmountLevel | null | undefined;
};

/** 量の単位。G=フードなど重さで量る商品、ML=スープ・ミルクなど液体の商品。商品のカロリー・内容量と、記録・プリセットの量はこの単位になる */
export type FoodAmountUnit =
  | 'G'
  | 'ML';

/** あいまいモードの与えた量。LESS=少なめ、NORMAL=普通（基準量のとおり）、MORE=多め */
export type GivenAmountLevel =
  | 'LESS'
  | 'MORE'
  | 'NORMAL';

/** 省略した項目は変えない */
export type UpdateFeedingPresetInput = {
  /** あいまいモードの、与えた量の増減率（%）。LESS は基準量からこの割合だけ少なく、MORE は多くする。0〜100 */
  givenAmountRate?: number | null | undefined;
  /** 指定すると、すべての明細を置き換える */
  items?: Array<FeedingPresetItemInput> | null | undefined;
  /** あいまいモードの、残した量の増減率（%）。LITTLE は与えた量のこの割合を残し、MOST はこの割合だけ食べたとする。0〜50 */
  leftoverRate?: number | null | undefined;
  /** 変えるときは、items も新しい記録のしかたで指定する */
  mode?: FeedingMode | null | undefined;
  /** 100 文字以内 */
  name?: string | null | undefined;
};

export type FeedingPresetsPageQueryVariables = Exact<{ [key: string]: never; }>;


export type FeedingPresetsPageQuery = { households: Array<{ id: string, name: string, feedingPresets: Array<{ id: string, name: string, mode: FeedingMode, givenAmountRate: number | null, leftoverRate: number | null, items: Array<{ foodProductId: string, foodProductName: string, amountUnit: FoodAmountUnit, givenAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, baseAmount: number | null, foodProduct: { id: string, image: { id: string, thumbnailUrl: string | null } | null } | null }> }> }> };

export type NewFeedingPresetPageQueryVariables = Exact<{ [key: string]: never; }>;


export type NewFeedingPresetPageQuery = { households: Array<{ id: string, name: string, foodProducts: Array<{ id: string, name: string, amountUnit: FoodAmountUnit, packageAmountG: number, packageUnit: string | null, archivedAt: string | null, image: { id: string, thumbnailUrl: string | null } | null }> }> };

export type EditFeedingPresetPageQueryVariables = Exact<{
  id: string;
}>;


export type EditFeedingPresetPageQuery = { feedingPreset: { id: string, name: string, mode: FeedingMode, givenAmountRate: number | null, leftoverRate: number | null, household: { id: string, name: string, foodProducts: Array<{ id: string, name: string, amountUnit: FoodAmountUnit, packageAmountG: number, packageUnit: string | null, archivedAt: string | null, image: { id: string, thumbnailUrl: string | null } | null }> }, items: Array<{ foodProductId: string, foodProductName: string, amountUnit: FoodAmountUnit, givenAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, baseAmount: number | null, foodProduct: { id: string, image: { id: string, thumbnailUrl: string | null } | null } | null }> } | null };

export type CreateFeedingPresetMutationVariables = Exact<{
  input: CreateFeedingPresetInput;
}>;


export type CreateFeedingPresetMutation = { createFeedingPreset: { feedingPreset: { id: string } } };

export type UpdateFeedingPresetMutationVariables = Exact<{
  id: string;
  input: UpdateFeedingPresetInput;
}>;


export type UpdateFeedingPresetMutation = { updateFeedingPreset: { feedingPreset: { id: string, name: string, mode: FeedingMode, givenAmountRate: number | null, leftoverRate: number | null, items: Array<{ foodProductId: string, foodProductName: string, amountUnit: FoodAmountUnit, givenAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, baseAmount: number | null, foodProduct: { id: string, image: { id: string, thumbnailUrl: string | null } | null } | null }> } } };

export type ReorderFeedingPresetsMutationVariables = Exact<{
  householdId: string;
  ids: Array<string> | string;
}>;


export type ReorderFeedingPresetsMutation = { reorderFeedingPresets: { household: { id: string, feedingPresets: Array<{ id: string }> } } };

export type DeleteFeedingPresetMutationVariables = Exact<{
  id: string;
}>;


export type DeleteFeedingPresetMutation = { deleteFeedingPreset: string };

export type FeedingPresetFieldsFragment = { id: string, name: string, mode: FeedingMode, givenAmountRate: number | null, leftoverRate: number | null, items: Array<{ foodProductId: string, foodProductName: string, amountUnit: FoodAmountUnit, givenAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, baseAmount: number | null, foodProduct: { id: string, image: { id: string, thumbnailUrl: string | null } | null } | null }> };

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
export const FeedingPresetFieldsFragmentDoc = new TypedDocumentString(`
    fragment FeedingPresetFields on FeedingPreset {
  id
  name
  mode
  givenAmountRate
  leftoverRate
  items {
    foodProductId
    foodProductName
    amountUnit
    givenAmountG
    givenAmountLevel
    baseAmount
    foodProduct {
      id
      image {
        id
        thumbnailUrl
      }
    }
  }
}
    `, {"fragmentName":"FeedingPresetFields"}) as unknown as TypedDocumentString<FeedingPresetFieldsFragment, unknown>;
export const FeedingPresetsPageDocument = new TypedDocumentString(`
    query FeedingPresetsPage {
  households {
    id
    name
    feedingPresets {
      ...FeedingPresetFields
    }
  }
}
    fragment FeedingPresetFields on FeedingPreset {
  id
  name
  mode
  givenAmountRate
  leftoverRate
  items {
    foodProductId
    foodProductName
    amountUnit
    givenAmountG
    givenAmountLevel
    baseAmount
    foodProduct {
      id
      image {
        id
        thumbnailUrl
      }
    }
  }
}`) as unknown as TypedDocumentString<FeedingPresetsPageQuery, FeedingPresetsPageQueryVariables>;
export const NewFeedingPresetPageDocument = new TypedDocumentString(`
    query NewFeedingPresetPage {
  households {
    id
    name
    foodProducts {
      ...FoodProductOptionFields
    }
  }
}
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
}`) as unknown as TypedDocumentString<NewFeedingPresetPageQuery, NewFeedingPresetPageQueryVariables>;
export const EditFeedingPresetPageDocument = new TypedDocumentString(`
    query EditFeedingPresetPage($id: ID!) {
  feedingPreset(id: $id) {
    ...FeedingPresetFields
    household {
      id
      name
      foodProducts {
        ...FoodProductOptionFields
      }
    }
  }
}
    fragment FeedingPresetFields on FeedingPreset {
  id
  name
  mode
  givenAmountRate
  leftoverRate
  items {
    foodProductId
    foodProductName
    amountUnit
    givenAmountG
    givenAmountLevel
    baseAmount
    foodProduct {
      id
      image {
        id
        thumbnailUrl
      }
    }
  }
}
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
}`) as unknown as TypedDocumentString<EditFeedingPresetPageQuery, EditFeedingPresetPageQueryVariables>;
export const CreateFeedingPresetDocument = new TypedDocumentString(`
    mutation CreateFeedingPreset($input: CreateFeedingPresetInput!) {
  createFeedingPreset(input: $input) {
    feedingPreset {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<CreateFeedingPresetMutation, CreateFeedingPresetMutationVariables>;
export const UpdateFeedingPresetDocument = new TypedDocumentString(`
    mutation UpdateFeedingPreset($id: ID!, $input: UpdateFeedingPresetInput!) {
  updateFeedingPreset(id: $id, input: $input) {
    feedingPreset {
      ...FeedingPresetFields
    }
  }
}
    fragment FeedingPresetFields on FeedingPreset {
  id
  name
  mode
  givenAmountRate
  leftoverRate
  items {
    foodProductId
    foodProductName
    amountUnit
    givenAmountG
    givenAmountLevel
    baseAmount
    foodProduct {
      id
      image {
        id
        thumbnailUrl
      }
    }
  }
}`) as unknown as TypedDocumentString<UpdateFeedingPresetMutation, UpdateFeedingPresetMutationVariables>;
export const ReorderFeedingPresetsDocument = new TypedDocumentString(`
    mutation ReorderFeedingPresets($householdId: ID!, $ids: [ID!]!) {
  reorderFeedingPresets(householdId: $householdId, ids: $ids) {
    household {
      id
      feedingPresets {
        id
      }
    }
  }
}
    `) as unknown as TypedDocumentString<ReorderFeedingPresetsMutation, ReorderFeedingPresetsMutationVariables>;
export const DeleteFeedingPresetDocument = new TypedDocumentString(`
    mutation DeleteFeedingPreset($id: ID!) {
  deleteFeedingPreset(id: $id)
}
    `) as unknown as TypedDocumentString<DeleteFeedingPresetMutation, DeleteFeedingPresetMutationVariables>;
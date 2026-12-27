import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateFeedingRecordInput = {
  /** あいまいモードの、与えた量の増減率（%）。LESS は基準量からこの割合だけ少なく、MORE は多くする。0〜100。省略すると 5 */
  givenAmountRate?: number | null | undefined;
  /** 与えた商品。1 つ以上 */
  items: Array<FeedingRecordItemInput>;
  /** あいまいモードの、残した量の増減率（%）。LITTLE は与えた量のこの割合を残し、MOST はこの割合だけ食べたとする。0〜50。省略すると 5 */
  leftoverRate?: number | null | undefined;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  mode: FeedingMode;
  occurredDate: string;
  occurredTime: string;
};

/** 量の記録のしかた。STRICT=厳格モード（量った量を記録する）、APPROXIMATE=あいまいモード（量を段階で記録し、商品ごとの基準量と増減率から推定する） */
export type FeedingMode =
  | 'APPROXIMATE'
  | 'STRICT';

/** 商品ごとの量。厳格モードでは givenAmountG・leftoverAmountG が、あいまいモードでは givenAmountLevel・leftoverLevel・baseAmount が要る */
export type FeedingRecordItemInput = {
  /** あいまいモードの基準量。与えた量の「普通」にあたる量（商品の amountUnit の単位） */
  baseAmount?: number | null | undefined;
  /** ねこの家の商品。保管庫の商品は選べない（編集する記録がもともと使っている商品は残せる） */
  foodProductId: string;
  /** 与えた量（商品の amountUnit の単位） */
  givenAmountG?: number | null | undefined;
  givenAmountLevel?: GivenAmountLevel | null | undefined;
  /** 残した量（商品の amountUnit の単位）。与えた量以下 */
  leftoverAmountG?: number | null | undefined;
  leftoverLevel?: LeftoverLevel | null | undefined;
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

/** あいまいモードの残した量。NONE=完食、LITTLE=少し残し、MOST=ほとんど残し */
export type LeftoverLevel =
  | 'LITTLE'
  | 'MOST'
  | 'NONE';

export type RecordChangeAction =
  | 'CREATE'
  | 'UPDATE';

/** アイコンを見分けられる AI のアプリ */
export type RecordContributorApp =
  | 'CLAUDE'
  | 'GEMINI'
  | 'META'
  | 'OPENAI'
  | 'PERPLEXITY';

/** USER=画面から、AI=AI との接続から、API=API から */
export type RecordContributorKind =
  | 'AI'
  | 'API'
  | 'USER';

/** 省略した項目は変えない。null を指定すると空にする（空にできる項目だけ） */
export type UpdateFeedingRecordInput = {
  /** あいまいモードの、与えた量の増減率（%）。LESS は基準量からこの割合だけ少なく、MORE は多くする。0〜100 */
  givenAmountRate?: number | null | undefined;
  /** 指定すると、すべての明細を置き換える */
  items?: Array<FeedingRecordItemInput> | null | undefined;
  /** あいまいモードの、残した量の増減率（%）。LITTLE は与えた量のこの割合を残し、MOST はこの割合だけ食べたとする。0〜50 */
  leftoverRate?: number | null | undefined;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  /** 変えるときは、items も新しい記録のしかたで指定する */
  mode?: FeedingMode | null | undefined;
  occurredDate?: string | null | undefined;
  occurredTime?: string | null | undefined;
};

export type FeedingRecordsPageQueryVariables = Exact<{
  catId: string;
  after?: string | null | undefined;
  before?: string | null | undefined;
}>;


export type FeedingRecordsPageQuery = { cat: { id: string, name: string, memorialDate: string | null, feedingRecords: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, occurredDate: string, occurredTime: string, mode: FeedingMode, memo: string | null, totals: { intakeG: number | null, intakeMl: number | null, kcal: number } | null, items: Array<{ id: string, foodProductName: string, amountUnit: FoodAmountUnit, givenAmountG: number | null, leftoverAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, leftoverLevel: LeftoverLevel | null, foodProduct: { id: string, image: { id: string, thumbnailUrl: string | null } | null } | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> } } | null };

export type FeedingChartQueryVariables = Exact<{
  catId: string;
}>;


export type FeedingChartQuery = { cat: { id: string, feedingChart: Array<{ date: string, totals: { intakeG: number | null, intakeMl: number | null, kcal: number } }> } | null };

export type NewFeedingRecordPageQueryVariables = Exact<{
  catId: string;
}>;


export type NewFeedingRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null, recentFoodProducts: Array<{ id: string }>, household: { id: string, foodProducts: Array<{ id: string, name: string, amountUnit: FoodAmountUnit, packageAmountG: number, packageUnit: string | null, archivedAt: string | null, image: { id: string, thumbnailUrl: string | null } | null }>, feedingPresets: Array<{ id: string, name: string, mode: FeedingMode, givenAmountRate: number | null, leftoverRate: number | null, items: Array<{ foodProductId: string, foodProductName: string, amountUnit: FoodAmountUnit, givenAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, baseAmount: number | null, foodProduct: { id: string, image: { id: string, thumbnailUrl: string | null } | null } | null }> }> } } | null };

export type EditFeedingRecordPageQueryVariables = Exact<{
  catId: string;
  id: string;
}>;


export type EditFeedingRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null, household: { id: string, foodProducts: Array<{ id: string, name: string, amountUnit: FoodAmountUnit, packageAmountG: number, packageUnit: string | null, archivedAt: string | null, image: { id: string, thumbnailUrl: string | null } | null }>, feedingPresets: Array<{ id: string, name: string, mode: FeedingMode, givenAmountRate: number | null, leftoverRate: number | null, items: Array<{ foodProductId: string, foodProductName: string, amountUnit: FoodAmountUnit, givenAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, baseAmount: number | null, foodProduct: { id: string, image: { id: string, thumbnailUrl: string | null } | null } | null }> }> } } | null, feedingRecord: { id: string, occurredDate: string, occurredTime: string, mode: FeedingMode, givenAmountRate: number | null, leftoverRate: number | null, memo: string | null, items: Array<{ id: string, foodProductId: string, givenAmountG: number | null, leftoverAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, leftoverLevel: LeftoverLevel | null, baseAmount: number | null, foodProduct: { id: string, name: string, amountUnit: FoodAmountUnit, packageAmountG: number, packageUnit: string | null, archivedAt: string | null, household: { id: string }, image: { id: string, thumbnailUrl: string | null } | null } | null }> } | null };

export type HouseholdFeedingRecordPageQueryVariables = Exact<{ [key: string]: never; }>;


export type HouseholdFeedingRecordPageQuery = { cats: Array<{ id: string, memorialDate: string | null, household: { id: string } }> };

export type CreateFeedingRecordMutationVariables = Exact<{
  catId: string;
  input: CreateFeedingRecordInput;
}>;


export type CreateFeedingRecordMutation = { createFeedingRecord: { record: { id: string } } | null };

export type DeleteFeedingRecordMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeleteFeedingRecordMutation = { deleteFeedingRecord: string };

export type UpdateFeedingRecordMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdateFeedingRecordInput;
}>;


export type UpdateFeedingRecordMutation = { updateFeedingRecord: { record: { id: string, occurredDate: string, occurredTime: string, mode: FeedingMode, givenAmountRate: number | null, leftoverRate: number | null, memo: string | null, items: Array<{ id: string, foodProductId: string, givenAmountG: number | null, leftoverAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, leftoverLevel: LeftoverLevel | null, baseAmount: number | null, foodProduct: { id: string, name: string, amountUnit: FoodAmountUnit, packageAmountG: number, packageUnit: string | null, archivedAt: string | null, household: { id: string }, image: { id: string, thumbnailUrl: string | null } | null } | null }> } } };

export type FeedingItemAmountsFragment = { amountUnit: FoodAmountUnit, givenAmountG: number | null, leftoverAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, leftoverLevel: LeftoverLevel | null };

export type FeedingRecordFormChoicesFragment = { id: string, foodProducts: Array<{ id: string, name: string, amountUnit: FoodAmountUnit, packageAmountG: number, packageUnit: string | null, archivedAt: string | null, image: { id: string, thumbnailUrl: string | null } | null }>, feedingPresets: Array<{ id: string, name: string, mode: FeedingMode, givenAmountRate: number | null, leftoverRate: number | null, items: Array<{ foodProductId: string, foodProductName: string, amountUnit: FoodAmountUnit, givenAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, baseAmount: number | null, foodProduct: { id: string, image: { id: string, thumbnailUrl: string | null } | null } | null }> }> };

export type FeedingRecordFormValuesFragment = { id: string, occurredDate: string, occurredTime: string, mode: FeedingMode, givenAmountRate: number | null, leftoverRate: number | null, memo: string | null, items: Array<{ id: string, foodProductId: string, givenAmountG: number | null, leftoverAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, leftoverLevel: LeftoverLevel | null, baseAmount: number | null, foodProduct: { id: string, name: string, amountUnit: FoodAmountUnit, packageAmountG: number, packageUnit: string | null, archivedAt: string | null, household: { id: string }, image: { id: string, thumbnailUrl: string | null } | null } | null }> };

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
export const FeedingItemAmountsFragmentDoc = new TypedDocumentString(`
    fragment FeedingItemAmounts on FeedingRecordItem {
  amountUnit
  givenAmountG
  leftoverAmountG
  givenAmountLevel
  leftoverLevel
}
    `, {"fragmentName":"FeedingItemAmounts"}) as unknown as TypedDocumentString<FeedingItemAmountsFragment, unknown>;
export const FeedingRecordFormChoicesFragmentDoc = new TypedDocumentString(`
    fragment FeedingRecordFormChoices on Household {
  id
  foodProducts {
    ...FoodProductOptionFields
  }
  feedingPresets {
    ...FeedingPresetFields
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
}`, {"fragmentName":"FeedingRecordFormChoices"}) as unknown as TypedDocumentString<FeedingRecordFormChoicesFragment, unknown>;
export const FeedingRecordFormValuesFragmentDoc = new TypedDocumentString(`
    fragment FeedingRecordFormValues on FeedingRecord {
  id
  occurredDate
  occurredTime
  mode
  givenAmountRate
  leftoverRate
  memo
  items {
    id
    foodProductId
    givenAmountG
    leftoverAmountG
    givenAmountLevel
    leftoverLevel
    baseAmount
    foodProduct {
      ...FoodProductOptionFields
      household {
        id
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
}`, {"fragmentName":"FeedingRecordFormValues"}) as unknown as TypedDocumentString<FeedingRecordFormValuesFragment, unknown>;
export const FeedingRecordsPageDocument = new TypedDocumentString(`
    query FeedingRecordsPage($catId: ID!, $after: String, $before: String) {
  cat(id: $catId) {
    id
    name
    memorialDate
    feedingRecords(after: $after, before: $before) {
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      edges {
        node {
          id
          occurredDate
          occurredTime
          mode
          memo
          totals {
            intakeG
            intakeMl
            kcal
          }
          items {
            id
            foodProductName
            ...FeedingItemAmounts
            foodProduct {
              id
              image {
                id
                thumbnailUrl
              }
            }
          }
          contributions {
            ...RecordContributionsFields
          }
        }
      }
    }
  }
}
    fragment FeedingItemAmounts on FeedingRecordItem {
  amountUnit
  givenAmountG
  leftoverAmountG
  givenAmountLevel
  leftoverLevel
}
fragment RecordContributionsFields on RecordContributions {
  contributors {
    kind
    userName
    iconMediaAssetId
    clientName
    app
    tokenName
  }
  history {
    action
    contributorIndex
    changedAt
  }
}`) as unknown as TypedDocumentString<FeedingRecordsPageQuery, FeedingRecordsPageQueryVariables>;
export const FeedingChartDocument = new TypedDocumentString(`
    query FeedingChart($catId: ID!) {
  cat(id: $catId) {
    id
    feedingChart {
      date
      totals {
        intakeG
        intakeMl
        kcal
      }
    }
  }
}
    `) as unknown as TypedDocumentString<FeedingChartQuery, FeedingChartQueryVariables>;
export const NewFeedingRecordPageDocument = new TypedDocumentString(`
    query NewFeedingRecordPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
    recentFoodProducts {
      id
    }
    household {
      ...FeedingRecordFormChoices
    }
  }
}
    fragment FeedingRecordFormChoices on Household {
  id
  foodProducts {
    ...FoodProductOptionFields
  }
  feedingPresets {
    ...FeedingPresetFields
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
}`) as unknown as TypedDocumentString<NewFeedingRecordPageQuery, NewFeedingRecordPageQueryVariables>;
export const EditFeedingRecordPageDocument = new TypedDocumentString(`
    query EditFeedingRecordPage($catId: ID!, $id: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
    household {
      ...FeedingRecordFormChoices
    }
  }
  feedingRecord(catId: $catId, id: $id) {
    ...FeedingRecordFormValues
  }
}
    fragment FeedingRecordFormChoices on Household {
  id
  foodProducts {
    ...FoodProductOptionFields
  }
  feedingPresets {
    ...FeedingPresetFields
  }
}
fragment FeedingRecordFormValues on FeedingRecord {
  id
  occurredDate
  occurredTime
  mode
  givenAmountRate
  leftoverRate
  memo
  items {
    id
    foodProductId
    givenAmountG
    leftoverAmountG
    givenAmountLevel
    leftoverLevel
    baseAmount
    foodProduct {
      ...FoodProductOptionFields
      household {
        id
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
}`) as unknown as TypedDocumentString<EditFeedingRecordPageQuery, EditFeedingRecordPageQueryVariables>;
export const HouseholdFeedingRecordPageDocument = new TypedDocumentString(`
    query HouseholdFeedingRecordPage {
  cats {
    id
    memorialDate
    household {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<HouseholdFeedingRecordPageQuery, HouseholdFeedingRecordPageQueryVariables>;
export const CreateFeedingRecordDocument = new TypedDocumentString(`
    mutation CreateFeedingRecord($catId: ID!, $input: CreateFeedingRecordInput!) {
  createFeedingRecord(catId: $catId, input: $input) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<CreateFeedingRecordMutation, CreateFeedingRecordMutationVariables>;
export const DeleteFeedingRecordDocument = new TypedDocumentString(`
    mutation DeleteFeedingRecord($catId: ID!, $id: ID!) {
  deleteFeedingRecord(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteFeedingRecordMutation, DeleteFeedingRecordMutationVariables>;
export const UpdateFeedingRecordDocument = new TypedDocumentString(`
    mutation UpdateFeedingRecord($catId: ID!, $id: ID!, $input: UpdateFeedingRecordInput!) {
  updateFeedingRecord(catId: $catId, id: $id, input: $input) {
    record {
      ...FeedingRecordFormValues
    }
  }
}
    fragment FeedingRecordFormValues on FeedingRecord {
  id
  occurredDate
  occurredTime
  mode
  givenAmountRate
  leftoverRate
  memo
  items {
    id
    foodProductId
    givenAmountG
    leftoverAmountG
    givenAmountLevel
    leftoverLevel
    baseAmount
    foodProduct {
      ...FoodProductOptionFields
      household {
        id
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
}`) as unknown as TypedDocumentString<UpdateFeedingRecordMutation, UpdateFeedingRecordMutationVariables>;
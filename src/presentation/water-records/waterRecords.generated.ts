import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateWaterRecordInput = {
  hasSpill?: boolean;
  measurementMethod: WaterMeasurementMethod;
  memo?: string | null | undefined;
  occurredDate: string;
  occurredTime: string;
  remainingAmountMl?: number | null | undefined;
  subjectiveAmount?: WaterSubjectiveAmount | null | undefined;
  suppliedAmountMl: number;
  wasWaterChanged?: boolean;
};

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
export type UpdateWaterRecordInput = {
  hasSpill?: boolean | null | undefined;
  measurementMethod?: WaterMeasurementMethod | null | undefined;
  memo?: string | null | undefined;
  occurredDate?: string | null | undefined;
  occurredTime?: string | null | undefined;
  remainingAmountMl?: number | null | undefined;
  subjectiveAmount?: WaterSubjectiveAmount | null | undefined;
  suppliedAmountMl?: number | null | undefined;
  wasWaterChanged?: boolean | null | undefined;
};

/** 測定方法。MEASURING_CUP=計量カップ、SCALE=秤、VISUAL=目視 */
export type WaterMeasurementMethod =
  | 'MEASURING_CUP'
  | 'SCALE'
  | 'VISUAL';

/** 主観評価。MORE=多い、USUAL=いつも通り、LESS=少ない */
export type WaterSubjectiveAmount =
  | 'LESS'
  | 'MORE'
  | 'USUAL';

export type WaterRecordsPageQueryVariables = Exact<{
  catId: string;
  after?: string | null | undefined;
  before?: string | null | undefined;
}>;


export type WaterRecordsPageQuery = { cat: { id: string, name: string, memorialDate: string | null, waterRecords: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, occurredDate: string, occurredTime: string, measurementMethod: WaterMeasurementMethod, suppliedAmountMl: number, remainingAmountMl: number | null, estimatedIntakeMl: number | null, hasSpill: boolean, wasWaterChanged: boolean, subjectiveAmount: WaterSubjectiveAmount | null, memo: string | null, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> } } | null };

export type NewWaterRecordPageQueryVariables = Exact<{
  catId: string;
}>;


export type NewWaterRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null };

export type EditWaterRecordPageQueryVariables = Exact<{
  catId: string;
  id: string;
}>;


export type EditWaterRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null, waterRecord: { id: string, occurredDate: string, occurredTime: string, measurementMethod: WaterMeasurementMethod, suppliedAmountMl: number, remainingAmountMl: number | null, hasSpill: boolean, wasWaterChanged: boolean, subjectiveAmount: WaterSubjectiveAmount | null, memo: string | null } | null };

export type WaterRecordFormValuesFragment = { id: string, occurredDate: string, occurredTime: string, measurementMethod: WaterMeasurementMethod, suppliedAmountMl: number, remainingAmountMl: number | null, hasSpill: boolean, wasWaterChanged: boolean, subjectiveAmount: WaterSubjectiveAmount | null, memo: string | null };

export type CreateWaterRecordMutationVariables = Exact<{
  catId: string;
  input: CreateWaterRecordInput;
}>;


export type CreateWaterRecordMutation = { createWaterRecord: { id: string } };

export type UpdateWaterRecordMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdateWaterRecordInput;
}>;


export type UpdateWaterRecordMutation = { updateWaterRecord: { id: string } };

export type DeleteWaterRecordMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeleteWaterRecordMutation = { deleteWaterRecord: string };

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
export const WaterRecordFormValuesFragmentDoc = new TypedDocumentString(`
    fragment WaterRecordFormValues on WaterRecord {
  id
  occurredDate
  occurredTime
  measurementMethod
  suppliedAmountMl
  remainingAmountMl
  hasSpill
  wasWaterChanged
  subjectiveAmount
  memo
}
    `, {"fragmentName":"WaterRecordFormValues"}) as unknown as TypedDocumentString<WaterRecordFormValuesFragment, unknown>;
export const WaterRecordsPageDocument = new TypedDocumentString(`
    query WaterRecordsPage($catId: ID!, $after: String, $before: String) {
  cat(id: $catId) {
    id
    name
    memorialDate
    waterRecords(after: $after, before: $before) {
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
          measurementMethod
          suppliedAmountMl
          remainingAmountMl
          estimatedIntakeMl
          hasSpill
          wasWaterChanged
          subjectiveAmount
          memo
          contributions {
            ...RecordContributionsFields
          }
        }
      }
    }
  }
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
}`) as unknown as TypedDocumentString<WaterRecordsPageQuery, WaterRecordsPageQueryVariables>;
export const NewWaterRecordPageDocument = new TypedDocumentString(`
    query NewWaterRecordPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
}
    `) as unknown as TypedDocumentString<NewWaterRecordPageQuery, NewWaterRecordPageQueryVariables>;
export const EditWaterRecordPageDocument = new TypedDocumentString(`
    query EditWaterRecordPage($catId: ID!, $id: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
  waterRecord(catId: $catId, id: $id) {
    ...WaterRecordFormValues
  }
}
    fragment WaterRecordFormValues on WaterRecord {
  id
  occurredDate
  occurredTime
  measurementMethod
  suppliedAmountMl
  remainingAmountMl
  hasSpill
  wasWaterChanged
  subjectiveAmount
  memo
}`) as unknown as TypedDocumentString<EditWaterRecordPageQuery, EditWaterRecordPageQueryVariables>;
export const CreateWaterRecordDocument = new TypedDocumentString(`
    mutation CreateWaterRecord($catId: ID!, $input: CreateWaterRecordInput!) {
  createWaterRecord(catId: $catId, input: $input) {
    id
  }
}
    `) as unknown as TypedDocumentString<CreateWaterRecordMutation, CreateWaterRecordMutationVariables>;
export const UpdateWaterRecordDocument = new TypedDocumentString(`
    mutation UpdateWaterRecord($catId: ID!, $id: ID!, $input: UpdateWaterRecordInput!) {
  updateWaterRecord(catId: $catId, id: $id, input: $input) {
    id
  }
}
    `) as unknown as TypedDocumentString<UpdateWaterRecordMutation, UpdateWaterRecordMutationVariables>;
export const DeleteWaterRecordDocument = new TypedDocumentString(`
    mutation DeleteWaterRecord($catId: ID!, $id: ID!) {
  deleteWaterRecord(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteWaterRecordMutation, DeleteWaterRecordMutationVariables>;
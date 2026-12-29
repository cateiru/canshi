import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateWeightRecordInput = {
  /** ボディコンディションスコア（1〜5）。1=痩せ、2=やや痩せ、3=理想体重、4=やや肥満、5=肥満 */
  bcs?: number | null | undefined;
  /** ねこの体重（kg）。DIRECT のとき必須で、AUTO では使わない */
  catWeightKg?: number | null | undefined;
  /** ねこを抱えて量った、人間を含んだ体重（kg）。AUTO のとき必須 */
  combinedWeightKg?: number | null | undefined;
  /** 人間だけの体重（kg）。AUTO のとき必須 */
  humanWeightKg?: number | null | undefined;
  inputMethod: WeightInputMethod;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  occurredDate: string;
  occurredTime: string;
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
export type UpdateWeightRecordInput = {
  /** ボディコンディションスコア（1〜5）。1=痩せ、2=やや痩せ、3=理想体重、4=やや肥満、5=肥満 */
  bcs?: number | null | undefined;
  /** ねこの体重（kg）。inputMethod を省略してこれを指定すると DIRECT になり、人間の体重は、一緒に指定しなければ空にする */
  catWeightKg?: number | null | undefined;
  /** ねこを抱えて量った、人間を含んだ体重（kg）。AUTO のとき必須 */
  combinedWeightKg?: number | null | undefined;
  /** 人間だけの体重（kg）。AUTO のとき必須 */
  humanWeightKg?: number | null | undefined;
  inputMethod?: WeightInputMethod | null | undefined;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  occurredDate?: string | null | undefined;
  occurredTime?: string | null | undefined;
};

/** 量り方。AUTO=ねこを抱えて量り、人間だけの体重との差をねこの体重にする、DIRECT=ねこの体重をそのまま記録する */
export type WeightInputMethod =
  | 'AUTO'
  | 'DIRECT';

export type WeightRecordsPageQueryVariables = Exact<{
  catId: string;
  after?: string | null | undefined;
  before?: string | null | undefined;
}>;


export type WeightRecordsPageQuery = { cat: { id: string, name: string, memorialDate: string | null, weightRecords: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, occurredDate: string, occurredTime: string, inputMethod: WeightInputMethod, catWeightKg: number, bcs: number | null, memo: string | null, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> } } | null };

export type WeightChartQueryVariables = Exact<{
  catId: string;
}>;


export type WeightChartQuery = { cat: { id: string, weightChart: Array<{ recordId: string, date: string, time: string, catWeightKg: number }> } | null };

export type NewWeightRecordPageQueryVariables = Exact<{
  catId: string;
}>;


export type NewWeightRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null };

export type EditWeightRecordPageQueryVariables = Exact<{
  catId: string;
  id: string;
}>;


export type EditWeightRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null, weightRecord: { id: string, occurredDate: string, occurredTime: string, inputMethod: WeightInputMethod, combinedWeightKg: number | null, humanWeightKg: number | null, catWeightKg: number, bcs: number | null, memo: string | null } | null };

export type WeightRecordFormValuesFragment = { id: string, occurredDate: string, occurredTime: string, inputMethod: WeightInputMethod, combinedWeightKg: number | null, humanWeightKg: number | null, catWeightKg: number, bcs: number | null, memo: string | null };

export type CreateWeightRecordMutationVariables = Exact<{
  catId: string;
  input: CreateWeightRecordInput;
}>;


export type CreateWeightRecordMutation = { createWeightRecord: { record: { id: string } } };

export type UpdateWeightRecordMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdateWeightRecordInput;
}>;


export type UpdateWeightRecordMutation = { updateWeightRecord: { record: { id: string } } };

export type DeleteWeightRecordMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeleteWeightRecordMutation = { deleteWeightRecord: string };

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
export const WeightRecordFormValuesFragmentDoc = new TypedDocumentString(`
    fragment WeightRecordFormValues on WeightRecord {
  id
  occurredDate
  occurredTime
  inputMethod
  combinedWeightKg
  humanWeightKg
  catWeightKg
  bcs
  memo
}
    `, {"fragmentName":"WeightRecordFormValues"}) as unknown as TypedDocumentString<WeightRecordFormValuesFragment, unknown>;
export const WeightRecordsPageDocument = new TypedDocumentString(`
    query WeightRecordsPage($catId: ID!, $after: String, $before: String) {
  cat(id: $catId) {
    id
    name
    memorialDate
    weightRecords(after: $after, before: $before) {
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
          inputMethod
          catWeightKg
          bcs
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
}`) as unknown as TypedDocumentString<WeightRecordsPageQuery, WeightRecordsPageQueryVariables>;
export const WeightChartDocument = new TypedDocumentString(`
    query WeightChart($catId: ID!) {
  cat(id: $catId) {
    id
    weightChart {
      recordId
      date
      time
      catWeightKg
    }
  }
}
    `) as unknown as TypedDocumentString<WeightChartQuery, WeightChartQueryVariables>;
export const NewWeightRecordPageDocument = new TypedDocumentString(`
    query NewWeightRecordPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
}
    `) as unknown as TypedDocumentString<NewWeightRecordPageQuery, NewWeightRecordPageQueryVariables>;
export const EditWeightRecordPageDocument = new TypedDocumentString(`
    query EditWeightRecordPage($catId: ID!, $id: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
  weightRecord(catId: $catId, id: $id) {
    ...WeightRecordFormValues
  }
}
    fragment WeightRecordFormValues on WeightRecord {
  id
  occurredDate
  occurredTime
  inputMethod
  combinedWeightKg
  humanWeightKg
  catWeightKg
  bcs
  memo
}`) as unknown as TypedDocumentString<EditWeightRecordPageQuery, EditWeightRecordPageQueryVariables>;
export const CreateWeightRecordDocument = new TypedDocumentString(`
    mutation CreateWeightRecord($catId: ID!, $input: CreateWeightRecordInput!) {
  createWeightRecord(catId: $catId, input: $input) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<CreateWeightRecordMutation, CreateWeightRecordMutationVariables>;
export const UpdateWeightRecordDocument = new TypedDocumentString(`
    mutation UpdateWeightRecord($catId: ID!, $id: ID!, $input: UpdateWeightRecordInput!) {
  updateWeightRecord(catId: $catId, id: $id, input: $input) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateWeightRecordMutation, UpdateWeightRecordMutationVariables>;
export const DeleteWeightRecordDocument = new TypedDocumentString(`
    mutation DeleteWeightRecord($catId: ID!, $id: ID!) {
  deleteWeightRecord(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteWeightRecordMutation, DeleteWeightRecordMutationVariables>;
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** 抜け毛の量。LESS は少ない、USUAL はいつも通り、MORE は多い */
export type BrushingShedAmount =
  | 'LESS'
  | 'MORE'
  | 'USUAL';

export type CreateBrushingRecordInput = {
  /** ブラッシングにかけた時間（分）。1〜600 */
  durationMinutes?: number | null | undefined;
  hasMats?: boolean;
  hasSkinIssue?: boolean;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  performedDate: string;
  performedTime: string;
  shedAmount?: BrushingShedAmount | null | undefined;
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
export type UpdateBrushingRecordInput = {
  /** ブラッシングにかけた時間（分）。1〜600 */
  durationMinutes?: number | null | undefined;
  hasMats?: boolean | null | undefined;
  hasSkinIssue?: boolean | null | undefined;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  performedDate?: string | null | undefined;
  performedTime?: string | null | undefined;
  shedAmount?: BrushingShedAmount | null | undefined;
};

export type BrushingRecordsPageQueryVariables = Exact<{
  catId: string;
  after?: string | null | undefined;
  before?: string | null | undefined;
  readsLatest: boolean;
}>;


export type BrushingRecordsPageQuery = { cat: { id: string, name: string, memorialDate: string | null, brushingRecords: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, performedDate: string, performedTime: string, durationMinutes: number | null, shedAmount: BrushingShedAmount | null, hasMats: boolean, hasSkinIssue: boolean, memo: string | null, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> }, latest?: { edges: Array<{ node: { id: string, performedDate: string, performedTime: string } }> } } | null };

export type NewBrushingRecordPageQueryVariables = Exact<{
  catId: string;
}>;


export type NewBrushingRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null };

export type EditBrushingRecordPageQueryVariables = Exact<{
  catId: string;
  id: string;
}>;


export type EditBrushingRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null, brushingRecord: { id: string, performedDate: string, performedTime: string, durationMinutes: number | null, shedAmount: BrushingShedAmount | null, hasMats: boolean, hasSkinIssue: boolean, memo: string | null } | null };

export type BrushingRecordFormValuesFragment = { id: string, performedDate: string, performedTime: string, durationMinutes: number | null, shedAmount: BrushingShedAmount | null, hasMats: boolean, hasSkinIssue: boolean, memo: string | null };

export type CreateBrushingRecordMutationVariables = Exact<{
  catId: string;
  input: CreateBrushingRecordInput;
}>;


export type CreateBrushingRecordMutation = { createBrushingRecord: { record: { id: string } } };

export type UpdateBrushingRecordMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdateBrushingRecordInput;
}>;


export type UpdateBrushingRecordMutation = { updateBrushingRecord: { record: { id: string } } };

export type DeleteBrushingRecordMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeleteBrushingRecordMutation = { deleteBrushingRecord: string };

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
export const BrushingRecordFormValuesFragmentDoc = new TypedDocumentString(`
    fragment BrushingRecordFormValues on BrushingRecord {
  id
  performedDate
  performedTime
  durationMinutes
  shedAmount
  hasMats
  hasSkinIssue
  memo
}
    `, {"fragmentName":"BrushingRecordFormValues"}) as unknown as TypedDocumentString<BrushingRecordFormValuesFragment, unknown>;
export const BrushingRecordsPageDocument = new TypedDocumentString(`
    query BrushingRecordsPage($catId: ID!, $after: String, $before: String, $readsLatest: Boolean!) {
  cat(id: $catId) {
    id
    name
    memorialDate
    brushingRecords(after: $after, before: $before) {
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      edges {
        node {
          id
          performedDate
          performedTime
          durationMinutes
          shedAmount
          hasMats
          hasSkinIssue
          memo
          contributions {
            ...RecordContributionsFields
          }
        }
      }
    }
    latest: brushingRecords(first: 1) @include(if: $readsLatest) {
      edges {
        node {
          id
          performedDate
          performedTime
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
}`) as unknown as TypedDocumentString<BrushingRecordsPageQuery, BrushingRecordsPageQueryVariables>;
export const NewBrushingRecordPageDocument = new TypedDocumentString(`
    query NewBrushingRecordPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
}
    `) as unknown as TypedDocumentString<NewBrushingRecordPageQuery, NewBrushingRecordPageQueryVariables>;
export const EditBrushingRecordPageDocument = new TypedDocumentString(`
    query EditBrushingRecordPage($catId: ID!, $id: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
  brushingRecord(catId: $catId, id: $id) {
    ...BrushingRecordFormValues
  }
}
    fragment BrushingRecordFormValues on BrushingRecord {
  id
  performedDate
  performedTime
  durationMinutes
  shedAmount
  hasMats
  hasSkinIssue
  memo
}`) as unknown as TypedDocumentString<EditBrushingRecordPageQuery, EditBrushingRecordPageQueryVariables>;
export const CreateBrushingRecordDocument = new TypedDocumentString(`
    mutation CreateBrushingRecord($catId: ID!, $input: CreateBrushingRecordInput!) {
  createBrushingRecord(catId: $catId, input: $input) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<CreateBrushingRecordMutation, CreateBrushingRecordMutationVariables>;
export const UpdateBrushingRecordDocument = new TypedDocumentString(`
    mutation UpdateBrushingRecord($catId: ID!, $id: ID!, $input: UpdateBrushingRecordInput!) {
  updateBrushingRecord(catId: $catId, id: $id, input: $input) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateBrushingRecordMutation, UpdateBrushingRecordMutationVariables>;
export const DeleteBrushingRecordDocument = new TypedDocumentString(`
    mutation DeleteBrushingRecord($catId: ID!, $id: ID!) {
  deleteBrushingRecord(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteBrushingRecordMutation, DeleteBrushingRecordMutationVariables>;
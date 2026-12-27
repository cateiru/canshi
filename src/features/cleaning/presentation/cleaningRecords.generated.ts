import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateCleaningRecordInput = {
  /** 掃除対象。有効なもの（isActive）に限る。追加した後は変えられない */
  cleaningTargetId: string;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  performedDate: string;
  performedTime: string;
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
export type UpdateCleaningRecordInput = {
  /** 500 文字以内 */
  memo?: string | null | undefined;
  performedDate?: string | null | undefined;
  performedTime?: string | null | undefined;
};

export type CleaningRecordsPageQueryVariables = Exact<{
  catId: string;
  targetId: string;
  after?: string | null | undefined;
  before?: string | null | undefined;
}>;


export type CleaningRecordsPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null, cleaningTarget: { id: string, name: string, isActive: boolean, records: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, performedDate: string, performedTime: string, memo: string | null, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> } } | null };

export type CleaningRecordChartQueryVariables = Exact<{
  catId: string;
  targetId: string;
  from: string;
  to: string;
}>;


export type CleaningRecordChartQuery = { cleaningTarget: { id: string, calendar: Array<{ date: string, count: number }> } | null };

export type NewCleaningRecordPageQueryVariables = Exact<{
  catId: string;
  targetId: string;
}>;


export type NewCleaningRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null, cleaningTarget: { id: string, name: string, isActive: boolean } | null };

export type EditCleaningRecordPageQueryVariables = Exact<{
  catId: string;
  targetId: string;
  id: string;
}>;


export type EditCleaningRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null, cleaningTarget: { id: string, name: string } | null, cleaningRecord: { cleaningTargetId: string, id: string, performedDate: string, performedTime: string, memo: string | null } | null };

export type CleaningRecordFormValuesFragment = { id: string, performedDate: string, performedTime: string, memo: string | null };

export type CreateCleaningRecordMutationVariables = Exact<{
  catId: string;
  input: CreateCleaningRecordInput;
}>;


export type CreateCleaningRecordMutation = { createCleaningRecord: { record: { id: string } } };

export type UpdateCleaningRecordMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdateCleaningRecordInput;
}>;


export type UpdateCleaningRecordMutation = { updateCleaningRecord: { record: { id: string, performedDate: string, performedTime: string, memo: string | null } } };

export type DeleteCleaningRecordMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeleteCleaningRecordMutation = { deleteCleaningRecord: string };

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
export const CleaningRecordFormValuesFragmentDoc = new TypedDocumentString(`
    fragment CleaningRecordFormValues on CleaningRecord {
  id
  performedDate
  performedTime
  memo
}
    `, {"fragmentName":"CleaningRecordFormValues"}) as unknown as TypedDocumentString<CleaningRecordFormValuesFragment, unknown>;
export const CleaningRecordsPageDocument = new TypedDocumentString(`
    query CleaningRecordsPage($catId: ID!, $targetId: ID!, $after: String, $before: String) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
  cleaningTarget(catId: $catId, id: $targetId) {
    id
    name
    isActive
    records(after: $after, before: $before) {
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
}`) as unknown as TypedDocumentString<CleaningRecordsPageQuery, CleaningRecordsPageQueryVariables>;
export const CleaningRecordChartDocument = new TypedDocumentString(`
    query CleaningRecordChart($catId: ID!, $targetId: ID!, $from: LocalDate!, $to: LocalDate!) {
  cleaningTarget(catId: $catId, id: $targetId) {
    id
    calendar(from: $from, to: $to) {
      date
      count
    }
  }
}
    `) as unknown as TypedDocumentString<CleaningRecordChartQuery, CleaningRecordChartQueryVariables>;
export const NewCleaningRecordPageDocument = new TypedDocumentString(`
    query NewCleaningRecordPage($catId: ID!, $targetId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
  cleaningTarget(catId: $catId, id: $targetId) {
    id
    name
    isActive
  }
}
    `) as unknown as TypedDocumentString<NewCleaningRecordPageQuery, NewCleaningRecordPageQueryVariables>;
export const EditCleaningRecordPageDocument = new TypedDocumentString(`
    query EditCleaningRecordPage($catId: ID!, $targetId: ID!, $id: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
  cleaningTarget(catId: $catId, id: $targetId) {
    id
    name
  }
  cleaningRecord(catId: $catId, id: $id) {
    cleaningTargetId
    ...CleaningRecordFormValues
  }
}
    fragment CleaningRecordFormValues on CleaningRecord {
  id
  performedDate
  performedTime
  memo
}`) as unknown as TypedDocumentString<EditCleaningRecordPageQuery, EditCleaningRecordPageQueryVariables>;
export const CreateCleaningRecordDocument = new TypedDocumentString(`
    mutation CreateCleaningRecord($catId: ID!, $input: CreateCleaningRecordInput!) {
  createCleaningRecord(catId: $catId, input: $input) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<CreateCleaningRecordMutation, CreateCleaningRecordMutationVariables>;
export const UpdateCleaningRecordDocument = new TypedDocumentString(`
    mutation UpdateCleaningRecord($catId: ID!, $id: ID!, $input: UpdateCleaningRecordInput!) {
  updateCleaningRecord(catId: $catId, id: $id, input: $input) {
    record {
      ...CleaningRecordFormValues
    }
  }
}
    fragment CleaningRecordFormValues on CleaningRecord {
  id
  performedDate
  performedTime
  memo
}`) as unknown as TypedDocumentString<UpdateCleaningRecordMutation, UpdateCleaningRecordMutationVariables>;
export const DeleteCleaningRecordDocument = new TypedDocumentString(`
    mutation DeleteCleaningRecord($catId: ID!, $id: ID!) {
  deleteCleaningRecord(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteCleaningRecordMutation, DeleteCleaningRecordMutationVariables>;
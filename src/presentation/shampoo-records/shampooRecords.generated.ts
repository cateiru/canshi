import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateShampooRecordInput = {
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
export type UpdateShampooRecordInput = {
  /** 500 文字以内 */
  memo?: string | null | undefined;
  performedDate?: string | null | undefined;
  performedTime?: string | null | undefined;
};

export type ShampooRecordsPageQueryVariables = Exact<{
  catId: string;
  after?: string | null | undefined;
  before?: string | null | undefined;
  readsLatest: boolean;
}>;


export type ShampooRecordsPageQuery = { cat: { id: string, name: string, memorialDate: string | null, shampooRecords: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, performedDate: string, performedTime: string, memo: string | null, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> }, latest?: { edges: Array<{ node: { id: string, performedDate: string, performedTime: string } }> } } | null };

export type NewShampooRecordPageQueryVariables = Exact<{
  catId: string;
}>;


export type NewShampooRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null };

export type EditShampooRecordPageQueryVariables = Exact<{
  catId: string;
  id: string;
}>;


export type EditShampooRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null, shampooRecord: { id: string, performedDate: string, performedTime: string, memo: string | null } | null };

export type ShampooRecordFormValuesFragment = { id: string, performedDate: string, performedTime: string, memo: string | null };

export type CreateShampooRecordMutationVariables = Exact<{
  catId: string;
  input: CreateShampooRecordInput;
}>;


export type CreateShampooRecordMutation = { createShampooRecord: { record: { id: string } } };

export type UpdateShampooRecordMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdateShampooRecordInput;
}>;


export type UpdateShampooRecordMutation = { updateShampooRecord: { record: { id: string } } };

export type DeleteShampooRecordMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeleteShampooRecordMutation = { deleteShampooRecord: string };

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
export const ShampooRecordFormValuesFragmentDoc = new TypedDocumentString(`
    fragment ShampooRecordFormValues on ShampooRecord {
  id
  performedDate
  performedTime
  memo
}
    `, {"fragmentName":"ShampooRecordFormValues"}) as unknown as TypedDocumentString<ShampooRecordFormValuesFragment, unknown>;
export const ShampooRecordsPageDocument = new TypedDocumentString(`
    query ShampooRecordsPage($catId: ID!, $after: String, $before: String, $readsLatest: Boolean!) {
  cat(id: $catId) {
    id
    name
    memorialDate
    shampooRecords(after: $after, before: $before) {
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
    latest: shampooRecords(first: 1) @include(if: $readsLatest) {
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
}`) as unknown as TypedDocumentString<ShampooRecordsPageQuery, ShampooRecordsPageQueryVariables>;
export const NewShampooRecordPageDocument = new TypedDocumentString(`
    query NewShampooRecordPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
}
    `) as unknown as TypedDocumentString<NewShampooRecordPageQuery, NewShampooRecordPageQueryVariables>;
export const EditShampooRecordPageDocument = new TypedDocumentString(`
    query EditShampooRecordPage($catId: ID!, $id: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
  shampooRecord(catId: $catId, id: $id) {
    ...ShampooRecordFormValues
  }
}
    fragment ShampooRecordFormValues on ShampooRecord {
  id
  performedDate
  performedTime
  memo
}`) as unknown as TypedDocumentString<EditShampooRecordPageQuery, EditShampooRecordPageQueryVariables>;
export const CreateShampooRecordDocument = new TypedDocumentString(`
    mutation CreateShampooRecord($catId: ID!, $input: CreateShampooRecordInput!) {
  createShampooRecord(catId: $catId, input: $input) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<CreateShampooRecordMutation, CreateShampooRecordMutationVariables>;
export const UpdateShampooRecordDocument = new TypedDocumentString(`
    mutation UpdateShampooRecord($catId: ID!, $id: ID!, $input: UpdateShampooRecordInput!) {
  updateShampooRecord(catId: $catId, id: $id, input: $input) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateShampooRecordMutation, UpdateShampooRecordMutationVariables>;
export const DeleteShampooRecordDocument = new TypedDocumentString(`
    mutation DeleteShampooRecord($catId: ID!, $id: ID!) {
  deleteShampooRecord(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteShampooRecordMutation, DeleteShampooRecordMutationVariables>;
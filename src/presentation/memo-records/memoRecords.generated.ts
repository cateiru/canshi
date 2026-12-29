import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateMemoRecordInput = {
  /** 2000 文字以内 */
  content: string;
  /** 付けるラベル。20 個まで */
  labels?: Array<MemoRecordLabelInput> | null | undefined;
  /** 添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する */
  mediaAssetIds?: Array<string> | null | undefined;
  /** 日付を残すときだけ指定する。recordedTime も要る */
  recordedDate?: string | null | undefined;
  recordedTime?: string | null | undefined;
};

export type MediaKind =
  | 'IMAGE'
  | 'VIDEO';

/** メモに付けるラベル */
export type MemoRecordLabelInput = {
  /** すでにあるラベルの ID。新しいラベルを付けるときは省略する。編集している間に削除されていれば、name のラベルを付ける */
  id?: string | null | undefined;
  /** ラベルの名前。30 文字以内。id を省略すると、家にあれば同じ名前のラベルを付け、なければ作って付ける */
  name: string;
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
export type UpdateMemoRecordInput = {
  /** 2000 文字以内 */
  content?: string | null | undefined;
  /** 付けるラベル。20 個まで。指定すると、すべてのラベルを付け直す */
  labels?: Array<MemoRecordLabelInput> | null | undefined;
  /** 添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する */
  mediaAssetIds?: Array<string> | null | undefined;
  /** null にすると、日付を残さないメモになる（時刻も空になる）。日付を残さないメモに日付を残すときは、recordedTime も要る */
  recordedDate?: string | null | undefined;
  recordedTime?: string | null | undefined;
};

export type MemoRecordsPageQueryVariables = Exact<{
  catId: string;
  labelId?: string | null | undefined;
  after?: string | null | undefined;
  before?: string | null | undefined;
}>;


export type MemoRecordsPageQuery = { cat: { id: string, name: string, memorialDate: string | null, household: { id: string, memoLabels: Array<{ id: string, name: string }> }, usedMemoLabels: Array<{ id: string }>, memoRecords: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, recordedDate: string | null, recordedTime: string | null, content: string, labels: Array<{ id: string, name: string }>, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> } } | null };

export type NewMemoRecordPageQueryVariables = Exact<{
  catId: string;
}>;


export type NewMemoRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null, household: { id: string, memoLabels: Array<{ id: string, name: string }> } } | null };

export type EditMemoRecordPageQueryVariables = Exact<{
  catId: string;
  id: string;
}>;


export type EditMemoRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null, household: { id: string, memoLabels: Array<{ id: string, name: string }> } } | null, memoRecord: { id: string, recordedDate: string | null, recordedTime: string | null, content: string, labels: Array<{ id: string, name: string }>, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }> } | null };

export type MemoRecordFormCatFragment = { id: string, name: string, memorialDate: string | null, household: { id: string, memoLabels: Array<{ id: string, name: string }> } };

export type MemoRecordFormValuesFragment = { id: string, recordedDate: string | null, recordedTime: string | null, content: string, labels: Array<{ id: string, name: string }>, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }> };

export type CreateMemoRecordMutationVariables = Exact<{
  catId: string;
  input: CreateMemoRecordInput;
}>;


export type CreateMemoRecordMutation = { createMemoRecord: { record: { id: string }, mediaError: { message: string } | null } };

export type UpdateMemoRecordMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdateMemoRecordInput;
}>;


export type UpdateMemoRecordMutation = { updateMemoRecord: { record: { id: string }, mediaError: { message: string } | null } };

export type DeleteMemoRecordMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeleteMemoRecordMutation = { deleteMemoRecord: string };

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
export const MemoRecordFormCatFragmentDoc = new TypedDocumentString(`
    fragment MemoRecordFormCat on Cat {
  id
  name
  memorialDate
  household {
    id
    memoLabels {
      id
      name
    }
  }
}
    `, {"fragmentName":"MemoRecordFormCat"}) as unknown as TypedDocumentString<MemoRecordFormCatFragment, unknown>;
export const MemoRecordFormValuesFragmentDoc = new TypedDocumentString(`
    fragment MemoRecordFormValues on MemoRecord {
  id
  recordedDate
  recordedTime
  content
  labels {
    id
    name
  }
  media {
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
}`, {"fragmentName":"MemoRecordFormValues"}) as unknown as TypedDocumentString<MemoRecordFormValuesFragment, unknown>;
export const MemoRecordsPageDocument = new TypedDocumentString(`
    query MemoRecordsPage($catId: ID!, $labelId: ID, $after: String, $before: String) {
  cat(id: $catId) {
    id
    name
    memorialDate
    household {
      id
      memoLabels {
        id
        name
      }
    }
    usedMemoLabels {
      id
    }
    memoRecords(labelId: $labelId, after: $after, before: $before) {
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      edges {
        node {
          id
          recordedDate
          recordedTime
          content
          labels {
            id
            name
          }
          media {
            ...MediaAssetFields
          }
          contributions {
            ...RecordContributionsFields
          }
        }
      }
    }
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
}`) as unknown as TypedDocumentString<MemoRecordsPageQuery, MemoRecordsPageQueryVariables>;
export const NewMemoRecordPageDocument = new TypedDocumentString(`
    query NewMemoRecordPage($catId: ID!) {
  cat(id: $catId) {
    ...MemoRecordFormCat
  }
}
    fragment MemoRecordFormCat on Cat {
  id
  name
  memorialDate
  household {
    id
    memoLabels {
      id
      name
    }
  }
}`) as unknown as TypedDocumentString<NewMemoRecordPageQuery, NewMemoRecordPageQueryVariables>;
export const EditMemoRecordPageDocument = new TypedDocumentString(`
    query EditMemoRecordPage($catId: ID!, $id: ID!) {
  cat(id: $catId) {
    ...MemoRecordFormCat
  }
  memoRecord(catId: $catId, id: $id) {
    ...MemoRecordFormValues
  }
}
    fragment MemoRecordFormCat on Cat {
  id
  name
  memorialDate
  household {
    id
    memoLabels {
      id
      name
    }
  }
}
fragment MemoRecordFormValues on MemoRecord {
  id
  recordedDate
  recordedTime
  content
  labels {
    id
    name
  }
  media {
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
}`) as unknown as TypedDocumentString<EditMemoRecordPageQuery, EditMemoRecordPageQueryVariables>;
export const CreateMemoRecordDocument = new TypedDocumentString(`
    mutation CreateMemoRecord($catId: ID!, $input: CreateMemoRecordInput!) {
  createMemoRecord(catId: $catId, input: $input) {
    record {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<CreateMemoRecordMutation, CreateMemoRecordMutationVariables>;
export const UpdateMemoRecordDocument = new TypedDocumentString(`
    mutation UpdateMemoRecord($catId: ID!, $id: ID!, $input: UpdateMemoRecordInput!) {
  updateMemoRecord(catId: $catId, id: $id, input: $input) {
    record {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateMemoRecordMutation, UpdateMemoRecordMutationVariables>;
export const DeleteMemoRecordDocument = new TypedDocumentString(`
    mutation DeleteMemoRecord($catId: ID!, $id: ID!) {
  deleteMemoRecord(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteMemoRecordMutation, DeleteMemoRecordMutationVariables>;
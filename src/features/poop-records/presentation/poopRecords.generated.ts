import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreatePoopRecordInput = {
  /** 50 文字以内 */
  amount?: string | null | undefined;
  /** 200 文字以内 */
  appetiteNote?: string | null | undefined;
  /** 50 文字以内 */
  color?: string | null | undefined;
  consistency: PoopConsistency;
  /** 200 文字以内 */
  energyNote?: string | null | undefined;
  hasBlood?: boolean;
  hasForeignObject?: boolean;
  /** 添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する */
  mediaAssetIds?: Array<string> | null | undefined;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  occurredDate: string;
  occurredTime: string;
};

export type MediaKind =
  | 'IMAGE'
  | 'VIDEO';

/** 状態。HARD=硬い、NORMAL=普通、SOFT=柔らかい、LIQUID=水様 */
export type PoopConsistency =
  | 'HARD'
  | 'LIQUID'
  | 'NORMAL'
  | 'SOFT';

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
export type UpdatePoopRecordInput = {
  /** 50 文字以内 */
  amount?: string | null | undefined;
  /** 200 文字以内 */
  appetiteNote?: string | null | undefined;
  /** 50 文字以内 */
  color?: string | null | undefined;
  consistency?: PoopConsistency | null | undefined;
  /** 200 文字以内 */
  energyNote?: string | null | undefined;
  hasBlood?: boolean | null | undefined;
  hasForeignObject?: boolean | null | undefined;
  /** 添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する */
  mediaAssetIds?: Array<string> | null | undefined;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  occurredDate?: string | null | undefined;
  occurredTime?: string | null | undefined;
};

export type PoopRecordsPageQueryVariables = Exact<{
  catId: string;
  after?: string | null | undefined;
  before?: string | null | undefined;
}>;


export type PoopRecordsPageQuery = { cat: { id: string, name: string, memorialDate: string | null, poopRecords: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, occurredDate: string, occurredTime: string, consistency: PoopConsistency, amount: string | null, color: string | null, hasBlood: boolean, hasForeignObject: boolean, appetiteNote: string | null, energyNote: string | null, memo: string | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> } } | null };

export type PoopRecordChartQueryVariables = Exact<{
  catId: string;
  from: string;
}>;


export type PoopRecordChartQuery = { cat: { id: string, poopChart: Array<{ recordId: string, date: string, time: string, consistency: PoopConsistency }> } | null };

export type NewPoopRecordPageQueryVariables = Exact<{
  catId: string;
}>;


export type NewPoopRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null };

export type EditPoopRecordPageQueryVariables = Exact<{
  catId: string;
  id: string;
}>;


export type EditPoopRecordPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null, poopRecord: { id: string, occurredDate: string, occurredTime: string, consistency: PoopConsistency, amount: string | null, color: string | null, hasBlood: boolean, hasForeignObject: boolean, appetiteNote: string | null, energyNote: string | null, memo: string | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }> } | null };

export type PoopRecordFormValuesFragment = { id: string, occurredDate: string, occurredTime: string, consistency: PoopConsistency, amount: string | null, color: string | null, hasBlood: boolean, hasForeignObject: boolean, appetiteNote: string | null, energyNote: string | null, memo: string | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }> };

export type CreatePoopRecordMutationVariables = Exact<{
  catId: string;
  input: CreatePoopRecordInput;
}>;


export type CreatePoopRecordMutation = { createPoopRecord: { record: { id: string }, mediaError: { message: string } | null } };

export type UpdatePoopRecordMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdatePoopRecordInput;
}>;


export type UpdatePoopRecordMutation = { updatePoopRecord: { record: { id: string }, mediaError: { message: string } | null } };

export type DeletePoopRecordMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeletePoopRecordMutation = { deletePoopRecord: string };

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
export const PoopRecordFormValuesFragmentDoc = new TypedDocumentString(`
    fragment PoopRecordFormValues on PoopRecord {
  id
  occurredDate
  occurredTime
  consistency
  amount
  color
  hasBlood
  hasForeignObject
  appetiteNote
  energyNote
  memo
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
}`, {"fragmentName":"PoopRecordFormValues"}) as unknown as TypedDocumentString<PoopRecordFormValuesFragment, unknown>;
export const PoopRecordsPageDocument = new TypedDocumentString(`
    query PoopRecordsPage($catId: ID!, $after: String, $before: String) {
  cat(id: $catId) {
    id
    name
    memorialDate
    poopRecords(after: $after, before: $before) {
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
          consistency
          amount
          color
          hasBlood
          hasForeignObject
          appetiteNote
          energyNote
          memo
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
}`) as unknown as TypedDocumentString<PoopRecordsPageQuery, PoopRecordsPageQueryVariables>;
export const PoopRecordChartDocument = new TypedDocumentString(`
    query PoopRecordChart($catId: ID!, $from: LocalDate!) {
  cat(id: $catId) {
    id
    poopChart(from: $from) {
      recordId
      date
      time
      consistency
    }
  }
}
    `) as unknown as TypedDocumentString<PoopRecordChartQuery, PoopRecordChartQueryVariables>;
export const NewPoopRecordPageDocument = new TypedDocumentString(`
    query NewPoopRecordPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
}
    `) as unknown as TypedDocumentString<NewPoopRecordPageQuery, NewPoopRecordPageQueryVariables>;
export const EditPoopRecordPageDocument = new TypedDocumentString(`
    query EditPoopRecordPage($catId: ID!, $id: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
  poopRecord(catId: $catId, id: $id) {
    ...PoopRecordFormValues
  }
}
    fragment PoopRecordFormValues on PoopRecord {
  id
  occurredDate
  occurredTime
  consistency
  amount
  color
  hasBlood
  hasForeignObject
  appetiteNote
  energyNote
  memo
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
}`) as unknown as TypedDocumentString<EditPoopRecordPageQuery, EditPoopRecordPageQueryVariables>;
export const CreatePoopRecordDocument = new TypedDocumentString(`
    mutation CreatePoopRecord($catId: ID!, $input: CreatePoopRecordInput!) {
  createPoopRecord(catId: $catId, input: $input) {
    record {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<CreatePoopRecordMutation, CreatePoopRecordMutationVariables>;
export const UpdatePoopRecordDocument = new TypedDocumentString(`
    mutation UpdatePoopRecord($catId: ID!, $id: ID!, $input: UpdatePoopRecordInput!) {
  updatePoopRecord(catId: $catId, id: $id, input: $input) {
    record {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<UpdatePoopRecordMutation, UpdatePoopRecordMutationVariables>;
export const DeletePoopRecordDocument = new TypedDocumentString(`
    mutation DeletePoopRecord($catId: ID!, $id: ID!) {
  deletePoopRecord(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeletePoopRecordMutation, DeletePoopRecordMutationVariables>;
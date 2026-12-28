import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateSymptomInput = {
  /** 200 文字以内 */
  appetiteNote?: string | null | undefined;
  /** 200 文字以内 */
  energyNote?: string | null | undefined;
  /** 100 文字以内 */
  frequencyOrSeverity?: string | null | undefined;
  /** 関連する通院の記録。同じ猫のものに限る */
  hospitalVisitId?: string | null | undefined;
  /** 添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する */
  mediaAssetIds?: Array<string> | null | undefined;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  onsetDate: string;
  onsetTime: string;
  status: SymptomStatus;
  /** 100 文字以内 */
  symptomType: string;
};

export type MediaKind =
  | 'IMAGE'
  | 'VIDEO';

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

/** 状態。ONGOING=継続中、IMPROVING=改善、RESOLVED=解消 */
export type SymptomStatus =
  | 'IMPROVING'
  | 'ONGOING'
  | 'RESOLVED';

/** 省略した項目は変えない。null を指定すると空にする（空にできる項目だけ） */
export type UpdateSymptomInput = {
  /** 200 文字以内 */
  appetiteNote?: string | null | undefined;
  /** 200 文字以内 */
  energyNote?: string | null | undefined;
  /** 100 文字以内 */
  frequencyOrSeverity?: string | null | undefined;
  /** 関連する通院の記録。同じ猫のものに限る */
  hospitalVisitId?: string | null | undefined;
  /** 添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する */
  mediaAssetIds?: Array<string> | null | undefined;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  onsetDate?: string | null | undefined;
  onsetTime?: string | null | undefined;
  status?: SymptomStatus | null | undefined;
  /** 100 文字以内 */
  symptomType?: string | null | undefined;
};

export type SymptomsPageQueryVariables = Exact<{
  catId: string;
  after?: string | null | undefined;
  before?: string | null | undefined;
}>;


export type SymptomsPageQuery = { cat: { id: string, name: string, memorialDate: string | null, symptoms: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, symptomType: string, onsetDate: string, onsetTime: string, frequencyOrSeverity: string | null, status: SymptomStatus, appetiteNote: string | null, energyNote: string | null, hospitalVisitId: string | null, memo: string | null, hospitalVisit: { id: string, visitedDate: string, reason: string } | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> } } | null };

export type NewSymptomPageQueryVariables = Exact<{
  catId: string;
}>;


export type NewSymptomPageQuery = { cat: { id: string, name: string, memorialDate: string | null, hospitalVisits: { edges: Array<{ node: { id: string, visitedDate: string, reason: string } }> } } | null };

export type EditSymptomPageQueryVariables = Exact<{
  catId: string;
  id: string;
}>;


export type EditSymptomPageQuery = { cat: { id: string, name: string, memorialDate: string | null, hospitalVisits: { edges: Array<{ node: { id: string, visitedDate: string, reason: string } }> } } | null, symptom: { id: string, symptomType: string, onsetDate: string, onsetTime: string, frequencyOrSeverity: string | null, status: SymptomStatus, appetiteNote: string | null, energyNote: string | null, hospitalVisitId: string | null, memo: string | null, hospitalVisit: { id: string, visitedDate: string, reason: string } | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }> } | null };

export type SymptomFormValuesFragment = { id: string, symptomType: string, onsetDate: string, onsetTime: string, frequencyOrSeverity: string | null, status: SymptomStatus, appetiteNote: string | null, energyNote: string | null, hospitalVisitId: string | null, memo: string | null, hospitalVisit: { id: string, visitedDate: string, reason: string } | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }> };

export type CreateSymptomMutationVariables = Exact<{
  catId: string;
  input: CreateSymptomInput;
}>;


export type CreateSymptomMutation = { createSymptom: { record: { id: string }, mediaError: { message: string } | null } };

export type UpdateSymptomMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdateSymptomInput;
}>;


export type UpdateSymptomMutation = { updateSymptom: { record: { id: string }, mediaError: { message: string } | null } };

export type DeleteSymptomMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeleteSymptomMutation = { deleteSymptom: string };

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
export const SymptomFormValuesFragmentDoc = new TypedDocumentString(`
    fragment SymptomFormValues on Symptom {
  id
  symptomType
  onsetDate
  onsetTime
  frequencyOrSeverity
  status
  appetiteNote
  energyNote
  hospitalVisitId
  hospitalVisit {
    ...HospitalVisitOption
  }
  memo
  media {
    ...MediaAssetFields
  }
}
    fragment HospitalVisitOption on HospitalVisit {
  id
  visitedDate
  reason
}
fragment MediaAssetFields on MediaAsset {
  id
  kind
  mimeType
  url
  thumbnailUrl
  width
  height
}`, {"fragmentName":"SymptomFormValues"}) as unknown as TypedDocumentString<SymptomFormValuesFragment, unknown>;
export const SymptomsPageDocument = new TypedDocumentString(`
    query SymptomsPage($catId: ID!, $after: String, $before: String) {
  cat(id: $catId) {
    id
    name
    memorialDate
    symptoms(after: $after, before: $before) {
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      edges {
        node {
          id
          symptomType
          onsetDate
          onsetTime
          frequencyOrSeverity
          status
          appetiteNote
          energyNote
          hospitalVisitId
          hospitalVisit {
            ...HospitalVisitOption
          }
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
    fragment HospitalVisitOption on HospitalVisit {
  id
  visitedDate
  reason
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
}`) as unknown as TypedDocumentString<SymptomsPageQuery, SymptomsPageQueryVariables>;
export const NewSymptomPageDocument = new TypedDocumentString(`
    query NewSymptomPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
    hospitalVisits(first: 100) {
      edges {
        node {
          ...HospitalVisitOption
        }
      }
    }
  }
}
    fragment HospitalVisitOption on HospitalVisit {
  id
  visitedDate
  reason
}`) as unknown as TypedDocumentString<NewSymptomPageQuery, NewSymptomPageQueryVariables>;
export const EditSymptomPageDocument = new TypedDocumentString(`
    query EditSymptomPage($catId: ID!, $id: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
    hospitalVisits(first: 100) {
      edges {
        node {
          ...HospitalVisitOption
        }
      }
    }
  }
  symptom(catId: $catId, id: $id) {
    ...SymptomFormValues
  }
}
    fragment SymptomFormValues on Symptom {
  id
  symptomType
  onsetDate
  onsetTime
  frequencyOrSeverity
  status
  appetiteNote
  energyNote
  hospitalVisitId
  hospitalVisit {
    ...HospitalVisitOption
  }
  memo
  media {
    ...MediaAssetFields
  }
}
fragment HospitalVisitOption on HospitalVisit {
  id
  visitedDate
  reason
}
fragment MediaAssetFields on MediaAsset {
  id
  kind
  mimeType
  url
  thumbnailUrl
  width
  height
}`) as unknown as TypedDocumentString<EditSymptomPageQuery, EditSymptomPageQueryVariables>;
export const CreateSymptomDocument = new TypedDocumentString(`
    mutation CreateSymptom($catId: ID!, $input: CreateSymptomInput!) {
  createSymptom(catId: $catId, input: $input) {
    record {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<CreateSymptomMutation, CreateSymptomMutationVariables>;
export const UpdateSymptomDocument = new TypedDocumentString(`
    mutation UpdateSymptom($catId: ID!, $id: ID!, $input: UpdateSymptomInput!) {
  updateSymptom(catId: $catId, id: $id, input: $input) {
    record {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateSymptomMutation, UpdateSymptomMutationVariables>;
export const DeleteSymptomDocument = new TypedDocumentString(`
    mutation DeleteSymptom($catId: ID!, $id: ID!) {
  deleteSymptom(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteSymptomMutation, DeleteSymptomMutationVariables>;
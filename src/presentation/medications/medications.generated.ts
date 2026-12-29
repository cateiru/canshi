import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateMedicationInput = {
  /** 1 回量（「1錠」など）。50 文字以内 */
  doseAmount: string;
  /** 1 日あたりの回数。1 以上 */
  dosesPerDay: number;
  /** 終了予定日。null なら終了未定。この日を過ぎると、自動で服薬歴になる */
  endDate?: string | null | undefined;
  /** 処方元の通院の記録。同じ猫のものに限る */
  hospitalVisitId?: string | null | undefined;
  /** 添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する */
  mediaAssetIds?: Array<string> | null | undefined;
  /** 薬名。100 文字以内 */
  name: string;
  /** 服用開始日 */
  startDate: string;
  /** 関連する症状の記録。同じ猫のものに限る */
  symptomId?: string | null | undefined;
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

/** 省略した項目は変えない。null を指定すると空にする（空にできる項目だけ） */
export type UpdateMedicationInput = {
  /** 1 回量（「1錠」など）。50 文字以内 */
  doseAmount?: string | null | undefined;
  /** 1 日あたりの回数。1 以上 */
  dosesPerDay?: number | null | undefined;
  /** 終了予定日。null なら終了未定。この日を過ぎると、自動で服薬歴になる */
  endDate?: string | null | undefined;
  /** 処方元の通院の記録。同じ猫のものに限る */
  hospitalVisitId?: string | null | undefined;
  /** 添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する */
  mediaAssetIds?: Array<string> | null | undefined;
  /** 薬名。100 文字以内 */
  name?: string | null | undefined;
  /** 服用開始日 */
  startDate?: string | null | undefined;
  /** 関連する症状の記録。同じ猫のものに限る */
  symptomId?: string | null | undefined;
};

export type MedicationsPageQueryVariables = Exact<{
  catId: string;
}>;


export type MedicationsPageQuery = { cat: { id: string, name: string, memorialDate: string | null, current: Array<{ id: string, name: string, doseAmount: string, dosesPerDay: number, startDate: string, endDate: string | null, symptomId: string | null, hospitalVisitId: string | null, archivedDate: string | null, isEnded: boolean, symptom: { id: string, symptomType: string } | null, hospitalVisit: { id: string, visitedDate: string, reason: string } | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }>, history: Array<{ id: string, name: string, doseAmount: string, dosesPerDay: number, startDate: string, endDate: string | null, symptomId: string | null, hospitalVisitId: string | null, archivedDate: string | null, isEnded: boolean, symptom: { id: string, symptomType: string } | null, hospitalVisit: { id: string, visitedDate: string, reason: string } | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }> } | null };

export type MedicationCardFragment = { id: string, name: string, doseAmount: string, dosesPerDay: number, startDate: string, endDate: string | null, symptomId: string | null, hospitalVisitId: string | null, archivedDate: string | null, isEnded: boolean, symptom: { id: string, symptomType: string } | null, hospitalVisit: { id: string, visitedDate: string, reason: string } | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } };

export type NewMedicationPageQueryVariables = Exact<{
  catId: string;
}>;


export type NewMedicationPageQuery = { cat: { id: string, name: string, memorialDate: string | null, symptoms: { edges: Array<{ node: { id: string, symptomType: string } }> }, hospitalVisits: { edges: Array<{ node: { id: string, visitedDate: string, reason: string } }> } } | null };

export type EditMedicationPageQueryVariables = Exact<{
  catId: string;
  id: string;
}>;


export type EditMedicationPageQuery = { cat: { id: string, name: string, memorialDate: string | null, symptoms: { edges: Array<{ node: { id: string, symptomType: string } }> }, hospitalVisits: { edges: Array<{ node: { id: string, visitedDate: string, reason: string } }> } } | null, medication: { id: string, name: string, doseAmount: string, dosesPerDay: number, startDate: string, endDate: string | null, symptomId: string | null, hospitalVisitId: string | null, symptom: { id: string, symptomType: string } | null, hospitalVisit: { id: string, visitedDate: string, reason: string } | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }> } | null };

export type MedicationFormValuesFragment = { id: string, name: string, doseAmount: string, dosesPerDay: number, startDate: string, endDate: string | null, symptomId: string | null, hospitalVisitId: string | null, symptom: { id: string, symptomType: string } | null, hospitalVisit: { id: string, visitedDate: string, reason: string } | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }> };

export type CreateMedicationMutationVariables = Exact<{
  catId: string;
  input: CreateMedicationInput;
}>;


export type CreateMedicationMutation = { createMedication: { record: { id: string }, mediaError: { message: string } | null } };

export type UpdateMedicationMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdateMedicationInput;
}>;


export type UpdateMedicationMutation = { updateMedication: { record: { id: string }, mediaError: { message: string } | null } };

export type DeleteMedicationMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeleteMedicationMutation = { deleteMedication: string };

export type ArchiveMedicationMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type ArchiveMedicationMutation = { archiveMedication: { record: { id: string } } };

export type RestoreMedicationMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type RestoreMedicationMutation = { restoreMedication: { record: { id: string } } };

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
export const MedicationCardFragmentDoc = new TypedDocumentString(`
    fragment MedicationCard on Medication {
  id
  name
  doseAmount
  dosesPerDay
  startDate
  endDate
  symptomId
  symptom {
    ...SymptomOption
  }
  hospitalVisitId
  hospitalVisit {
    ...HospitalVisitOption
  }
  media {
    ...MediaAssetFields
  }
  archivedDate
  isEnded
  contributions {
    ...RecordContributionsFields
  }
}
    fragment SymptomOption on Symptom {
  id
  symptomType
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
}`, {"fragmentName":"MedicationCard"}) as unknown as TypedDocumentString<MedicationCardFragment, unknown>;
export const MedicationFormValuesFragmentDoc = new TypedDocumentString(`
    fragment MedicationFormValues on Medication {
  id
  name
  doseAmount
  dosesPerDay
  startDate
  endDate
  symptomId
  symptom {
    ...SymptomOption
  }
  hospitalVisitId
  hospitalVisit {
    ...HospitalVisitOption
  }
  media {
    ...MediaAssetFields
  }
}
    fragment SymptomOption on Symptom {
  id
  symptomType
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
}`, {"fragmentName":"MedicationFormValues"}) as unknown as TypedDocumentString<MedicationFormValuesFragment, unknown>;
export const MedicationsPageDocument = new TypedDocumentString(`
    query MedicationsPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
    current: medications(isInHistory: false) {
      ...MedicationCard
    }
    history: medications(isInHistory: true) {
      ...MedicationCard
    }
  }
}
    fragment MedicationCard on Medication {
  id
  name
  doseAmount
  dosesPerDay
  startDate
  endDate
  symptomId
  symptom {
    ...SymptomOption
  }
  hospitalVisitId
  hospitalVisit {
    ...HospitalVisitOption
  }
  media {
    ...MediaAssetFields
  }
  archivedDate
  isEnded
  contributions {
    ...RecordContributionsFields
  }
}
fragment SymptomOption on Symptom {
  id
  symptomType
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
}`) as unknown as TypedDocumentString<MedicationsPageQuery, MedicationsPageQueryVariables>;
export const NewMedicationPageDocument = new TypedDocumentString(`
    query NewMedicationPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
    symptoms(first: 100) {
      edges {
        node {
          ...SymptomOption
        }
      }
    }
    hospitalVisits(first: 100) {
      edges {
        node {
          ...HospitalVisitOption
        }
      }
    }
  }
}
    fragment SymptomOption on Symptom {
  id
  symptomType
}
fragment HospitalVisitOption on HospitalVisit {
  id
  visitedDate
  reason
}`) as unknown as TypedDocumentString<NewMedicationPageQuery, NewMedicationPageQueryVariables>;
export const EditMedicationPageDocument = new TypedDocumentString(`
    query EditMedicationPage($catId: ID!, $id: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
    symptoms(first: 100) {
      edges {
        node {
          ...SymptomOption
        }
      }
    }
    hospitalVisits(first: 100) {
      edges {
        node {
          ...HospitalVisitOption
        }
      }
    }
  }
  medication(catId: $catId, id: $id) {
    ...MedicationFormValues
  }
}
    fragment MedicationFormValues on Medication {
  id
  name
  doseAmount
  dosesPerDay
  startDate
  endDate
  symptomId
  symptom {
    ...SymptomOption
  }
  hospitalVisitId
  hospitalVisit {
    ...HospitalVisitOption
  }
  media {
    ...MediaAssetFields
  }
}
fragment SymptomOption on Symptom {
  id
  symptomType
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
}`) as unknown as TypedDocumentString<EditMedicationPageQuery, EditMedicationPageQueryVariables>;
export const CreateMedicationDocument = new TypedDocumentString(`
    mutation CreateMedication($catId: ID!, $input: CreateMedicationInput!) {
  createMedication(catId: $catId, input: $input) {
    record {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<CreateMedicationMutation, CreateMedicationMutationVariables>;
export const UpdateMedicationDocument = new TypedDocumentString(`
    mutation UpdateMedication($catId: ID!, $id: ID!, $input: UpdateMedicationInput!) {
  updateMedication(catId: $catId, id: $id, input: $input) {
    record {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateMedicationMutation, UpdateMedicationMutationVariables>;
export const DeleteMedicationDocument = new TypedDocumentString(`
    mutation DeleteMedication($catId: ID!, $id: ID!) {
  deleteMedication(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteMedicationMutation, DeleteMedicationMutationVariables>;
export const ArchiveMedicationDocument = new TypedDocumentString(`
    mutation ArchiveMedication($catId: ID!, $id: ID!) {
  archiveMedication(catId: $catId, id: $id) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<ArchiveMedicationMutation, ArchiveMedicationMutationVariables>;
export const RestoreMedicationDocument = new TypedDocumentString(`
    mutation RestoreMedication($catId: ID!, $id: ID!) {
  restoreMedication(catId: $catId, id: $id) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<RestoreMedicationMutation, RestoreMedicationMutationVariables>;
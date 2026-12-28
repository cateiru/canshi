import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** 避妊・去勢手術の状況 */
export type CatNeuterStatus =
  | 'INTACT'
  | 'NEUTERED';

/** 性別 */
export type CatSex =
  | 'FEMALE'
  | 'MALE'
  | 'UNKNOWN';

export type CreateHospitalVisitInput = {
  /** 500 文字以内 */
  diagnosis?: string | null | undefined;
  /** 500 文字以内 */
  examinationResults?: string | null | undefined;
  /** 病院代（円）。指定すると、同じ日のカテゴリ「病院」の支出の記録を一緒に作る */
  expenseAmountYen?: number | null | undefined;
  /** 病院代を指定せずに、もうある支出の記録（受診日と同じ日の、カテゴリ「病院」のもの）と紐付けるときの ID */
  linkExpenseRecordId?: string | null | undefined;
  /** 添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する */
  mediaAssetIds?: Array<string> | null | undefined;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  /** 次回の受診予定。日付と時刻は、両方を指定するか、両方を空にする */
  nextVisitDate?: string | null | undefined;
  /** 次回の受診予定。日付と時刻は、両方を指定するか、両方を空にする */
  nextVisitTime?: string | null | undefined;
  /** 受診理由。200 文字以内 */
  reason: string;
  /** 関連する症状の記録。同じ猫のものに限る */
  symptomId?: string | null | undefined;
  /** 500 文字以内 */
  treatment?: string | null | undefined;
  visitedDate: string;
  visitedTime: string;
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
export type UpdateHospitalVisitInput = {
  /** 500 文字以内 */
  diagnosis?: string | null | undefined;
  /** 500 文字以内 */
  examinationResults?: string | null | undefined;
  /** 病院代（円）。支出の記録の金額も変わる。null を指定すると、その支出の記録を削除する（ほかの通院と共有していれば、紐付けだけを外す） */
  expenseAmountYen?: number | null | undefined;
  /** 添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する */
  mediaAssetIds?: Array<string> | null | undefined;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  /** 次回の受診予定。日付と時刻は、両方を指定するか、両方を空にする */
  nextVisitDate?: string | null | undefined;
  /** 次回の受診予定。日付と時刻は、両方を指定するか、両方を空にする */
  nextVisitTime?: string | null | undefined;
  /** 受診理由。200 文字以内 */
  reason?: string | null | undefined;
  /** 関連する症状の記録。同じ猫のものに限る */
  symptomId?: string | null | undefined;
  /** 500 文字以内 */
  treatment?: string | null | undefined;
  visitedDate?: string | null | undefined;
  visitedTime?: string | null | undefined;
};

export type HospitalVisitsPageQueryVariables = Exact<{
  catId: string;
  after?: string | null | undefined;
  before?: string | null | undefined;
}>;


export type HospitalVisitsPageQuery = { cat: { id: string, name: string, sex: CatSex, neuterStatus: CatNeuterStatus | null, memorialDate: string | null, hospitalVisits: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, visitedDate: string, visitedTime: string, reason: string, symptomId: string | null, diagnosis: string | null, examinationResults: string | null, treatment: string | null, nextVisitDate: string | null, nextVisitTime: string | null, memo: string | null, symptom: { id: string, symptomType: string } | null, medications: Array<{ id: string, name: string }>, expense: { id: string, amountYen: number } | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> } } | null };

export type HospitalVisitCalendarQueryVariables = Exact<{
  catId: string;
  from: string;
  to: string;
}>;


export type HospitalVisitCalendarQuery = { cat: { id: string, hospitalVisitCalendar: Array<{ date: string, count: number }> } | null };

export type LinkableExpensesQueryVariables = Exact<{
  householdId: string;
  date: string;
}>;


export type LinkableExpensesQuery = { linkableExpenses: Array<{ id: string, amountYen: number, memo: string | null, cats: Array<{ id: string, name: string }> }> };

export type LinkableExpenseFragment = { id: string, amountYen: number, memo: string | null, cats: Array<{ id: string, name: string }> };

export type MarkCatNeuteredMutationVariables = Exact<{
  id: string;
}>;


export type MarkCatNeuteredMutation = { markCatNeutered: { cat: { id: string, neuterStatus: CatNeuterStatus | null } } };

export type NewHospitalVisitPageQueryVariables = Exact<{
  catId: string;
}>;


export type NewHospitalVisitPageQuery = { cat: { id: string, name: string, memorialDate: string | null, household: { id: string }, symptoms: { edges: Array<{ node: { id: string, symptomType: string } }> } } | null };

export type EditHospitalVisitPageQueryVariables = Exact<{
  catId: string;
  id: string;
}>;


export type EditHospitalVisitPageQuery = { cat: { id: string, name: string, memorialDate: string | null, symptoms: { edges: Array<{ node: { id: string, symptomType: string } }> } } | null, hospitalVisit: { id: string, visitedDate: string, visitedTime: string, reason: string, symptomId: string | null, diagnosis: string | null, examinationResults: string | null, treatment: string | null, nextVisitDate: string | null, nextVisitTime: string | null, memo: string | null, symptom: { id: string, symptomType: string } | null, expense: { id: string, amountYen: number, hospitalVisits: Array<{ id: string }> } | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }> } | null };

export type HospitalVisitFormValuesFragment = { id: string, visitedDate: string, visitedTime: string, reason: string, symptomId: string | null, diagnosis: string | null, examinationResults: string | null, treatment: string | null, nextVisitDate: string | null, nextVisitTime: string | null, memo: string | null, symptom: { id: string, symptomType: string } | null, expense: { id: string, amountYen: number, hospitalVisits: Array<{ id: string }> } | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }> };

export type CreateHospitalVisitMutationVariables = Exact<{
  catId: string;
  input: CreateHospitalVisitInput;
}>;


export type CreateHospitalVisitMutation = { createHospitalVisit: { record: { id: string }, mediaError: { message: string } | null } };

export type UpdateHospitalVisitMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdateHospitalVisitInput;
}>;


export type UpdateHospitalVisitMutation = { updateHospitalVisit: { record: { id: string }, mediaError: { message: string } | null } };

export type DeleteHospitalVisitMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeleteHospitalVisitMutation = { deleteHospitalVisit: string };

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
export const LinkableExpenseFragmentDoc = new TypedDocumentString(`
    fragment LinkableExpense on Expense {
  id
  amountYen
  memo
  cats {
    id
    name
  }
}
    `, {"fragmentName":"LinkableExpense"}) as unknown as TypedDocumentString<LinkableExpenseFragment, unknown>;
export const HospitalVisitFormValuesFragmentDoc = new TypedDocumentString(`
    fragment HospitalVisitFormValues on HospitalVisit {
  id
  visitedDate
  visitedTime
  reason
  symptomId
  symptom {
    ...SymptomOption
  }
  diagnosis
  examinationResults
  treatment
  nextVisitDate
  nextVisitTime
  memo
  expense {
    id
    amountYen
    hospitalVisits {
      id
    }
  }
  media {
    ...MediaAssetFields
  }
}
    fragment SymptomOption on Symptom {
  id
  symptomType
}
fragment MediaAssetFields on MediaAsset {
  id
  kind
  mimeType
  url
  thumbnailUrl
  width
  height
}`, {"fragmentName":"HospitalVisitFormValues"}) as unknown as TypedDocumentString<HospitalVisitFormValuesFragment, unknown>;
export const HospitalVisitsPageDocument = new TypedDocumentString(`
    query HospitalVisitsPage($catId: ID!, $after: String, $before: String) {
  cat(id: $catId) {
    id
    name
    sex
    neuterStatus
    memorialDate
    hospitalVisits(after: $after, before: $before) {
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      edges {
        node {
          id
          visitedDate
          visitedTime
          reason
          symptomId
          symptom {
            ...SymptomOption
          }
          diagnosis
          examinationResults
          treatment
          nextVisitDate
          nextVisitTime
          memo
          medications {
            id
            name
          }
          expense {
            id
            amountYen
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
    fragment SymptomOption on Symptom {
  id
  symptomType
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
}`) as unknown as TypedDocumentString<HospitalVisitsPageQuery, HospitalVisitsPageQueryVariables>;
export const HospitalVisitCalendarDocument = new TypedDocumentString(`
    query HospitalVisitCalendar($catId: ID!, $from: LocalDate!, $to: LocalDate!) {
  cat(id: $catId) {
    id
    hospitalVisitCalendar(from: $from, to: $to) {
      date
      count
    }
  }
}
    `) as unknown as TypedDocumentString<HospitalVisitCalendarQuery, HospitalVisitCalendarQueryVariables>;
export const LinkableExpensesDocument = new TypedDocumentString(`
    query LinkableExpenses($householdId: ID!, $date: LocalDate!) {
  linkableExpenses(householdId: $householdId, date: $date) {
    ...LinkableExpense
  }
}
    fragment LinkableExpense on Expense {
  id
  amountYen
  memo
  cats {
    id
    name
  }
}`) as unknown as TypedDocumentString<LinkableExpensesQuery, LinkableExpensesQueryVariables>;
export const MarkCatNeuteredDocument = new TypedDocumentString(`
    mutation MarkCatNeutered($id: ID!) {
  markCatNeutered(id: $id) {
    cat {
      id
      neuterStatus
    }
  }
}
    `) as unknown as TypedDocumentString<MarkCatNeuteredMutation, MarkCatNeuteredMutationVariables>;
export const NewHospitalVisitPageDocument = new TypedDocumentString(`
    query NewHospitalVisitPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
    household {
      id
    }
    symptoms(first: 100) {
      edges {
        node {
          ...SymptomOption
        }
      }
    }
  }
}
    fragment SymptomOption on Symptom {
  id
  symptomType
}`) as unknown as TypedDocumentString<NewHospitalVisitPageQuery, NewHospitalVisitPageQueryVariables>;
export const EditHospitalVisitPageDocument = new TypedDocumentString(`
    query EditHospitalVisitPage($catId: ID!, $id: ID!) {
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
  }
  hospitalVisit(catId: $catId, id: $id) {
    ...HospitalVisitFormValues
  }
}
    fragment HospitalVisitFormValues on HospitalVisit {
  id
  visitedDate
  visitedTime
  reason
  symptomId
  symptom {
    ...SymptomOption
  }
  diagnosis
  examinationResults
  treatment
  nextVisitDate
  nextVisitTime
  memo
  expense {
    id
    amountYen
    hospitalVisits {
      id
    }
  }
  media {
    ...MediaAssetFields
  }
}
fragment SymptomOption on Symptom {
  id
  symptomType
}
fragment MediaAssetFields on MediaAsset {
  id
  kind
  mimeType
  url
  thumbnailUrl
  width
  height
}`) as unknown as TypedDocumentString<EditHospitalVisitPageQuery, EditHospitalVisitPageQueryVariables>;
export const CreateHospitalVisitDocument = new TypedDocumentString(`
    mutation CreateHospitalVisit($catId: ID!, $input: CreateHospitalVisitInput!) {
  createHospitalVisit(catId: $catId, input: $input) {
    record {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<CreateHospitalVisitMutation, CreateHospitalVisitMutationVariables>;
export const UpdateHospitalVisitDocument = new TypedDocumentString(`
    mutation UpdateHospitalVisit($catId: ID!, $id: ID!, $input: UpdateHospitalVisitInput!) {
  updateHospitalVisit(catId: $catId, id: $id, input: $input) {
    record {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateHospitalVisitMutation, UpdateHospitalVisitMutationVariables>;
export const DeleteHospitalVisitDocument = new TypedDocumentString(`
    mutation DeleteHospitalVisit($catId: ID!, $id: ID!) {
  deleteHospitalVisit(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteHospitalVisitMutation, DeleteHospitalVisitMutationVariables>;
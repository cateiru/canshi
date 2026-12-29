import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateMedicationDoseInput = {
  /** 服薬予定。追加した後は変えられない */
  medicationId: string;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  occurredDate: string;
  occurredTime: string;
  wasAdministered?: boolean;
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
export type UpdateMedicationDoseInput = {
  /** 500 文字以内 */
  memo?: string | null | undefined;
  occurredDate?: string | null | undefined;
  occurredTime?: string | null | undefined;
  wasAdministered?: boolean | null | undefined;
};

export type MedicationDosesPageQueryVariables = Exact<{
  catId: string;
  medicationId: string;
  after?: string | null | undefined;
  before?: string | null | undefined;
}>;


export type MedicationDosesPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null, medication: { id: string, name: string, doses: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, occurredDate: string, occurredTime: string, wasAdministered: boolean, memo: string | null, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> } } | null };

export type NewMedicationDosePageQueryVariables = Exact<{
  catId: string;
  medicationId: string;
}>;


export type NewMedicationDosePageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null, medication: { id: string, name: string } | null };

export type EditMedicationDosePageQueryVariables = Exact<{
  catId: string;
  medicationId: string;
  id: string;
}>;


export type EditMedicationDosePageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null, medication: { id: string, name: string } | null, medicationDose: { medicationId: string, id: string, occurredDate: string, occurredTime: string, wasAdministered: boolean, memo: string | null } | null };

export type MedicationDoseFormValuesFragment = { id: string, occurredDate: string, occurredTime: string, wasAdministered: boolean, memo: string | null };

export type CreateMedicationDoseMutationVariables = Exact<{
  catId: string;
  input: CreateMedicationDoseInput;
}>;


export type CreateMedicationDoseMutation = { createMedicationDose: { record: { id: string } } };

export type UpdateMedicationDoseMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdateMedicationDoseInput;
}>;


export type UpdateMedicationDoseMutation = { updateMedicationDose: { record: { id: string } } };

export type DeleteMedicationDoseMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeleteMedicationDoseMutation = { deleteMedicationDose: string };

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
export const MedicationDoseFormValuesFragmentDoc = new TypedDocumentString(`
    fragment MedicationDoseFormValues on MedicationDose {
  id
  occurredDate
  occurredTime
  wasAdministered
  memo
}
    `, {"fragmentName":"MedicationDoseFormValues"}) as unknown as TypedDocumentString<MedicationDoseFormValuesFragment, unknown>;
export const MedicationDosesPageDocument = new TypedDocumentString(`
    query MedicationDosesPage($catId: ID!, $medicationId: ID!, $after: String, $before: String) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
  medication(catId: $catId, id: $medicationId) {
    id
    name
    doses(after: $after, before: $before) {
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      edges {
        node {
          ...MedicationDoseFormValues
          contributions {
            ...RecordContributionsFields
          }
        }
      }
    }
  }
}
    fragment MedicationDoseFormValues on MedicationDose {
  id
  occurredDate
  occurredTime
  wasAdministered
  memo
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
}`) as unknown as TypedDocumentString<MedicationDosesPageQuery, MedicationDosesPageQueryVariables>;
export const NewMedicationDosePageDocument = new TypedDocumentString(`
    query NewMedicationDosePage($catId: ID!, $medicationId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
  medication(catId: $catId, id: $medicationId) {
    id
    name
  }
}
    `) as unknown as TypedDocumentString<NewMedicationDosePageQuery, NewMedicationDosePageQueryVariables>;
export const EditMedicationDosePageDocument = new TypedDocumentString(`
    query EditMedicationDosePage($catId: ID!, $medicationId: ID!, $id: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
  medication(catId: $catId, id: $medicationId) {
    id
    name
  }
  medicationDose(catId: $catId, id: $id) {
    medicationId
    ...MedicationDoseFormValues
  }
}
    fragment MedicationDoseFormValues on MedicationDose {
  id
  occurredDate
  occurredTime
  wasAdministered
  memo
}`) as unknown as TypedDocumentString<EditMedicationDosePageQuery, EditMedicationDosePageQueryVariables>;
export const CreateMedicationDoseDocument = new TypedDocumentString(`
    mutation CreateMedicationDose($catId: ID!, $input: CreateMedicationDoseInput!) {
  createMedicationDose(catId: $catId, input: $input) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<CreateMedicationDoseMutation, CreateMedicationDoseMutationVariables>;
export const UpdateMedicationDoseDocument = new TypedDocumentString(`
    mutation UpdateMedicationDose($catId: ID!, $id: ID!, $input: UpdateMedicationDoseInput!) {
  updateMedicationDose(catId: $catId, id: $id, input: $input) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateMedicationDoseMutation, UpdateMedicationDoseMutationVariables>;
export const DeleteMedicationDoseDocument = new TypedDocumentString(`
    mutation DeleteMedicationDose($catId: ID!, $id: ID!) {
  deleteMedicationDose(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteMedicationDoseMutation, DeleteMedicationDoseMutationVariables>;
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** 掃除の頻度の単位。DAYS は日ごと、MONTHS は月ごと */
export type CleaningFrequencyUnit =
  | 'DAYS'
  | 'MONTHS';

export type CreateCleaningTargetInput = {
  frequencyUnit: CleaningFrequencyUnit;
  /** 掃除の頻度。frequencyUnit と合わせて「7 日ごと」のようになる。1 以上 */
  frequencyValue: number;
  /** 掃除を記録・通知するか。false にすると、これまでの記録だけを読める */
  isActive?: boolean;
  /** 50 文字以内 */
  name: string;
  /** 通知する時刻。15 分刻み。null なら 18:00 に通知する */
  notifyTime?: string | null | undefined;
};

/** 省略した項目は変えない。null を指定すると空にする（空にできる項目だけ） */
export type UpdateCleaningTargetInput = {
  frequencyUnit?: CleaningFrequencyUnit | null | undefined;
  /** 掃除の頻度。frequencyUnit と合わせて「7 日ごと」のようになる。1 以上 */
  frequencyValue?: number | null | undefined;
  /** 掃除を記録・通知するか。false にすると、これまでの記録だけを読める */
  isActive?: boolean | null | undefined;
  /** 50 文字以内 */
  name?: string | null | undefined;
  /** 通知する時刻。15 分刻み。null なら 18:00 に通知する */
  notifyTime?: string | null | undefined;
};

export type CleaningPageQueryVariables = Exact<{
  catId: string;
}>;


export type CleaningPageQuery = { cat: { id: string, name: string, memorialDate: string | null, cleaningTargets: Array<{ id: string, name: string, notifyTime: string | null, isActive: boolean, lastPerformedDate: string | null, lastPerformedTime: string | null, nextDueDate: string | null, nextDueTime: string | null, isOverdue: boolean }> } | null };

export type NewCleaningTargetPageQueryVariables = Exact<{
  catId: string;
}>;


export type NewCleaningTargetPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null };

export type EditCleaningTargetPageQueryVariables = Exact<{
  catId: string;
  id: string;
}>;


export type EditCleaningTargetPageQuery = { cat: { id: string, name: string, memorialDate: string | null } | null, cleaningTarget: { id: string, name: string, frequencyValue: number, frequencyUnit: CleaningFrequencyUnit, notifyTime: string | null, isActive: boolean } | null };

export type CleaningTargetFormValuesFragment = { id: string, name: string, frequencyValue: number, frequencyUnit: CleaningFrequencyUnit, notifyTime: string | null, isActive: boolean };

export type CreateCleaningTargetMutationVariables = Exact<{
  catId: string;
  input: CreateCleaningTargetInput;
}>;


export type CreateCleaningTargetMutation = { createCleaningTarget: { record: { id: string } } };

export type UpdateCleaningTargetMutationVariables = Exact<{
  catId: string;
  id: string;
  input: UpdateCleaningTargetInput;
}>;


export type UpdateCleaningTargetMutation = { updateCleaningTarget: { record: { id: string, name: string, frequencyValue: number, frequencyUnit: CleaningFrequencyUnit, notifyTime: string | null, isActive: boolean } } };

export type DeleteCleaningTargetMutationVariables = Exact<{
  catId: string;
  id: string;
}>;


export type DeleteCleaningTargetMutation = { deleteCleaningTarget: string };

export type CreateCleaningRecordNowMutationVariables = Exact<{
  catId: string;
  cleaningTargetId: string;
}>;


export type CreateCleaningRecordNowMutation = { createCleaningRecordNow: { record: { id: string } } };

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
export const CleaningTargetFormValuesFragmentDoc = new TypedDocumentString(`
    fragment CleaningTargetFormValues on CleaningTarget {
  id
  name
  frequencyValue
  frequencyUnit
  notifyTime
  isActive
}
    `, {"fragmentName":"CleaningTargetFormValues"}) as unknown as TypedDocumentString<CleaningTargetFormValuesFragment, unknown>;
export const CleaningPageDocument = new TypedDocumentString(`
    query CleaningPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
    cleaningTargets {
      id
      name
      notifyTime
      isActive
      lastPerformedDate
      lastPerformedTime
      nextDueDate
      nextDueTime
      isOverdue
    }
  }
}
    `) as unknown as TypedDocumentString<CleaningPageQuery, CleaningPageQueryVariables>;
export const NewCleaningTargetPageDocument = new TypedDocumentString(`
    query NewCleaningTargetPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
}
    `) as unknown as TypedDocumentString<NewCleaningTargetPageQuery, NewCleaningTargetPageQueryVariables>;
export const EditCleaningTargetPageDocument = new TypedDocumentString(`
    query EditCleaningTargetPage($catId: ID!, $id: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
  }
  cleaningTarget(catId: $catId, id: $id) {
    ...CleaningTargetFormValues
  }
}
    fragment CleaningTargetFormValues on CleaningTarget {
  id
  name
  frequencyValue
  frequencyUnit
  notifyTime
  isActive
}`) as unknown as TypedDocumentString<EditCleaningTargetPageQuery, EditCleaningTargetPageQueryVariables>;
export const CreateCleaningTargetDocument = new TypedDocumentString(`
    mutation CreateCleaningTarget($catId: ID!, $input: CreateCleaningTargetInput!) {
  createCleaningTarget(catId: $catId, input: $input) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<CreateCleaningTargetMutation, CreateCleaningTargetMutationVariables>;
export const UpdateCleaningTargetDocument = new TypedDocumentString(`
    mutation UpdateCleaningTarget($catId: ID!, $id: ID!, $input: UpdateCleaningTargetInput!) {
  updateCleaningTarget(catId: $catId, id: $id, input: $input) {
    record {
      ...CleaningTargetFormValues
    }
  }
}
    fragment CleaningTargetFormValues on CleaningTarget {
  id
  name
  frequencyValue
  frequencyUnit
  notifyTime
  isActive
}`) as unknown as TypedDocumentString<UpdateCleaningTargetMutation, UpdateCleaningTargetMutationVariables>;
export const DeleteCleaningTargetDocument = new TypedDocumentString(`
    mutation DeleteCleaningTarget($catId: ID!, $id: ID!) {
  deleteCleaningTarget(catId: $catId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteCleaningTargetMutation, DeleteCleaningTargetMutationVariables>;
export const CreateCleaningRecordNowDocument = new TypedDocumentString(`
    mutation CreateCleaningRecordNow($catId: ID!, $cleaningTargetId: ID!) {
  createCleaningRecordNow(catId: $catId, cleaningTargetId: $cleaningTargetId) {
    record {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<CreateCleaningRecordNowMutation, CreateCleaningRecordNowMutationVariables>;
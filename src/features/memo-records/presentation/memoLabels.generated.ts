import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateMemoLabelInput = {
  /** ラベルを管理する家。登録した後は変えられない */
  householdId: string;
  /** 30 文字以内。家の中で、ほかのラベルと同じ名前にはできない */
  name: string;
};

/** 省略した項目は変えない */
export type UpdateMemoLabelInput = {
  /** 30 文字以内。家の中で、ほかのラベルと同じ名前にはできない */
  name?: string | null | undefined;
};

export type MemoLabelsPageQueryVariables = Exact<{
  householdId: string;
}>;


export type MemoLabelsPageQuery = { household: { id: string, name: string, memoLabels: Array<{ id: string, name: string, memoCount: number }> } | null };

export type CreateMemoLabelMutationVariables = Exact<{
  input: CreateMemoLabelInput;
}>;


export type CreateMemoLabelMutation = { createMemoLabel: { memoLabel: { id: string, name: string } } };

export type UpdateMemoLabelMutationVariables = Exact<{
  id: string;
  input: UpdateMemoLabelInput;
}>;


export type UpdateMemoLabelMutation = { updateMemoLabel: { memoLabel: { id: string, name: string } } };

export type DeleteMemoLabelMutationVariables = Exact<{
  id: string;
}>;


export type DeleteMemoLabelMutation = { deleteMemoLabel: string };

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

export const MemoLabelsPageDocument = new TypedDocumentString(`
    query MemoLabelsPage($householdId: ID!) {
  household(id: $householdId) {
    id
    name
    memoLabels {
      id
      name
      memoCount
    }
  }
}
    `) as unknown as TypedDocumentString<MemoLabelsPageQuery, MemoLabelsPageQueryVariables>;
export const CreateMemoLabelDocument = new TypedDocumentString(`
    mutation CreateMemoLabel($input: CreateMemoLabelInput!) {
  createMemoLabel(input: $input) {
    memoLabel {
      id
      name
    }
  }
}
    `) as unknown as TypedDocumentString<CreateMemoLabelMutation, CreateMemoLabelMutationVariables>;
export const UpdateMemoLabelDocument = new TypedDocumentString(`
    mutation UpdateMemoLabel($id: ID!, $input: UpdateMemoLabelInput!) {
  updateMemoLabel(id: $id, input: $input) {
    memoLabel {
      id
      name
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateMemoLabelMutation, UpdateMemoLabelMutationVariables>;
export const DeleteMemoLabelDocument = new TypedDocumentString(`
    mutation DeleteMemoLabel($id: ID!) {
  deleteMemoLabel(id: $id)
}
    `) as unknown as TypedDocumentString<DeleteMemoLabelMutation, DeleteMemoLabelMutationVariables>;
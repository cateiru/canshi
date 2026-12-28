import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** 生年月日のうち、わかっている範囲。YEAR・MONTH のとき、わからない部分は 1 月・1 日で補ってある */
export type CatBirthDatePrecision =
  | 'DAY'
  | 'MONTH'
  | 'YEAR';

/** 毛色（ベース色） */
export type CatCoatColor =
  | 'BLACK'
  | 'BLUE'
  | 'BLUE_CREAM'
  | 'BROWN'
  | 'CREAM'
  | 'DARK_BROWN'
  | 'RED'
  | 'SILVER'
  | 'TORTOISESHELL'
  | 'WHITE';

/** 避妊・去勢手術の状況 */
export type CatNeuterStatus =
  | 'INTACT'
  | 'NEUTERED';

/** 性別 */
export type CatSex =
  | 'FEMALE'
  | 'MALE'
  | 'UNKNOWN';

export type CreateCatInput = {
  /** お迎え日 */
  adoptedAt?: string | null | undefined;
  /** 生年月日。birthDatePrecision が YEAR・MONTH のとき、わからない月・日は 01 にする（例：2020 年 5 月生まれなら 2020-05-01） */
  birthDate?: string | null | undefined;
  /** 省略すると DAY */
  birthDatePrecision?: CatBirthDatePrecision | null | undefined;
  /** 猫種。50 文字以内 */
  breed?: string | null | undefined;
  coatColor?: CatCoatColor | null | undefined;
  /** ねこを飼う家。登録した後は変えられない */
  householdId: string;
  /** 50 文字以内 */
  name: string;
  neuterStatus?: CatNeuterStatus | null | undefined;
  sex: CatSex;
};

/** 省略した項目は変えない。null を指定すると空にする（空にできる項目だけ） */
export type UpdateCatInput = {
  /** お迎え日 */
  adoptedAt?: string | null | undefined;
  /** 生年月日。birthDatePrecision が YEAR・MONTH のとき、わからない月・日は 01 にする（例：2020 年 5 月生まれなら 2020-05-01） */
  birthDate?: string | null | undefined;
  birthDatePrecision?: CatBirthDatePrecision | null | undefined;
  /** 猫種。50 文字以内 */
  breed?: string | null | undefined;
  coatColor?: CatCoatColor | null | undefined;
  /** 50 文字以内 */
  name?: string | null | undefined;
  neuterStatus?: CatNeuterStatus | null | undefined;
  /** プロフィール画像。正方形に切り抜いてアップロードした下書きの ID（POST /api/media/uploads の応答の ID）。null を指定すると画像を外す */
  profileImageId?: string | null | undefined;
  sex?: CatSex | null | undefined;
};

export type CatsPageQueryVariables = Exact<{ [key: string]: never; }>;


export type CatsPageQuery = { households: Array<{ id: string, name: string, cats: Array<{ id: string, name: string, sex: CatSex, birthDate: string | null, birthDatePrecision: CatBirthDatePrecision, breed: string | null, adoptedAt: string | null, neuterStatus: CatNeuterStatus | null, coatColor: CatCoatColor | null, memorialDate: string | null, profileImage: { id: string } | null }> }> };

export type CatDetailPageQueryVariables = Exact<{
  id: string;
}>;


export type CatDetailPageQuery = { cat: { id: string, name: string, sex: CatSex, birthDate: string | null, birthDatePrecision: CatBirthDatePrecision, breed: string | null, adoptedAt: string | null, neuterStatus: CatNeuterStatus | null, coatColor: CatCoatColor | null, memorialDate: string | null, profileImage: { id: string } | null } | null };

export type NewCatPageQueryVariables = Exact<{ [key: string]: never; }>;


export type NewCatPageQuery = { households: Array<{ id: string, name: string }> };

export type EditCatPageQueryVariables = Exact<{
  id: string;
}>;


export type EditCatPageQuery = { cat: { id: string, name: string, sex: CatSex, birthDate: string | null, birthDatePrecision: CatBirthDatePrecision, breed: string | null, adoptedAt: string | null, neuterStatus: CatNeuterStatus | null, coatColor: CatCoatColor | null, memorialDate: string | null, profileImage: { id: string } | null } | null };

export type CatPageScopeQueryVariables = Exact<{
  id: string;
}>;


export type CatPageScopeQuery = { cat: { id: string, name: string, coatColor: CatCoatColor | null, memorialDate: string | null } | null };

export type CreateCatMutationVariables = Exact<{
  input: CreateCatInput;
}>;


export type CreateCatMutation = { createCat: { cat: { id: string, name: string, sex: CatSex, birthDate: string | null, birthDatePrecision: CatBirthDatePrecision, breed: string | null, adoptedAt: string | null, neuterStatus: CatNeuterStatus | null, coatColor: CatCoatColor | null, memorialDate: string | null, profileImage: { id: string } | null } } };

export type UpdateCatMutationVariables = Exact<{
  id: string;
  input: UpdateCatInput;
}>;


export type UpdateCatMutation = { updateCat: { cat: { id: string, name: string, sex: CatSex, birthDate: string | null, birthDatePrecision: CatBirthDatePrecision, breed: string | null, adoptedAt: string | null, neuterStatus: CatNeuterStatus | null, coatColor: CatCoatColor | null, memorialDate: string | null, profileImage: { id: string } | null }, mediaError: { message: string } | null } };

export type MemorializeCatMutationVariables = Exact<{
  id: string;
  memorialDate: string;
}>;


export type MemorializeCatMutation = { memorializeCat: { cat: { id: string, name: string, sex: CatSex, birthDate: string | null, birthDatePrecision: CatBirthDatePrecision, breed: string | null, adoptedAt: string | null, neuterStatus: CatNeuterStatus | null, coatColor: CatCoatColor | null, memorialDate: string | null, profileImage: { id: string } | null } } };

export type RestoreCatFromMemorialMutationVariables = Exact<{
  id: string;
}>;


export type RestoreCatFromMemorialMutation = { restoreCatFromMemorial: { cat: { id: string, name: string, sex: CatSex, birthDate: string | null, birthDatePrecision: CatBirthDatePrecision, breed: string | null, adoptedAt: string | null, neuterStatus: CatNeuterStatus | null, coatColor: CatCoatColor | null, memorialDate: string | null, profileImage: { id: string } | null } } };

export type DeleteCatMutationVariables = Exact<{
  id: string;
}>;


export type DeleteCatMutation = { deleteCat: string };

export type CatProfileFieldsFragment = { id: string, name: string, sex: CatSex, birthDate: string | null, birthDatePrecision: CatBirthDatePrecision, breed: string | null, adoptedAt: string | null, neuterStatus: CatNeuterStatus | null, coatColor: CatCoatColor | null, memorialDate: string | null, profileImage: { id: string } | null };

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
export const CatProfileFieldsFragmentDoc = new TypedDocumentString(`
    fragment CatProfileFields on Cat {
  id
  name
  sex
  birthDate
  birthDatePrecision
  breed
  adoptedAt
  neuterStatus
  coatColor
  memorialDate
  profileImage {
    id
  }
}
    `, {"fragmentName":"CatProfileFields"}) as unknown as TypedDocumentString<CatProfileFieldsFragment, unknown>;
export const CatsPageDocument = new TypedDocumentString(`
    query CatsPage {
  households {
    id
    name
    cats {
      ...CatProfileFields
    }
  }
}
    fragment CatProfileFields on Cat {
  id
  name
  sex
  birthDate
  birthDatePrecision
  breed
  adoptedAt
  neuterStatus
  coatColor
  memorialDate
  profileImage {
    id
  }
}`) as unknown as TypedDocumentString<CatsPageQuery, CatsPageQueryVariables>;
export const CatDetailPageDocument = new TypedDocumentString(`
    query CatDetailPage($id: ID!) {
  cat(id: $id) {
    ...CatProfileFields
  }
}
    fragment CatProfileFields on Cat {
  id
  name
  sex
  birthDate
  birthDatePrecision
  breed
  adoptedAt
  neuterStatus
  coatColor
  memorialDate
  profileImage {
    id
  }
}`) as unknown as TypedDocumentString<CatDetailPageQuery, CatDetailPageQueryVariables>;
export const NewCatPageDocument = new TypedDocumentString(`
    query NewCatPage {
  households {
    id
    name
  }
}
    `) as unknown as TypedDocumentString<NewCatPageQuery, NewCatPageQueryVariables>;
export const EditCatPageDocument = new TypedDocumentString(`
    query EditCatPage($id: ID!) {
  cat(id: $id) {
    ...CatProfileFields
  }
}
    fragment CatProfileFields on Cat {
  id
  name
  sex
  birthDate
  birthDatePrecision
  breed
  adoptedAt
  neuterStatus
  coatColor
  memorialDate
  profileImage {
    id
  }
}`) as unknown as TypedDocumentString<EditCatPageQuery, EditCatPageQueryVariables>;
export const CatPageScopeDocument = new TypedDocumentString(`
    query CatPageScope($id: ID!) {
  cat(id: $id) {
    id
    name
    coatColor
    memorialDate
  }
}
    `) as unknown as TypedDocumentString<CatPageScopeQuery, CatPageScopeQueryVariables>;
export const CreateCatDocument = new TypedDocumentString(`
    mutation CreateCat($input: CreateCatInput!) {
  createCat(input: $input) {
    cat {
      ...CatProfileFields
    }
  }
}
    fragment CatProfileFields on Cat {
  id
  name
  sex
  birthDate
  birthDatePrecision
  breed
  adoptedAt
  neuterStatus
  coatColor
  memorialDate
  profileImage {
    id
  }
}`) as unknown as TypedDocumentString<CreateCatMutation, CreateCatMutationVariables>;
export const UpdateCatDocument = new TypedDocumentString(`
    mutation UpdateCat($id: ID!, $input: UpdateCatInput!) {
  updateCat(id: $id, input: $input) {
    cat {
      ...CatProfileFields
    }
    mediaError {
      message
    }
  }
}
    fragment CatProfileFields on Cat {
  id
  name
  sex
  birthDate
  birthDatePrecision
  breed
  adoptedAt
  neuterStatus
  coatColor
  memorialDate
  profileImage {
    id
  }
}`) as unknown as TypedDocumentString<UpdateCatMutation, UpdateCatMutationVariables>;
export const MemorializeCatDocument = new TypedDocumentString(`
    mutation MemorializeCat($id: ID!, $memorialDate: LocalDate!) {
  memorializeCat(id: $id, memorialDate: $memorialDate) {
    cat {
      ...CatProfileFields
    }
  }
}
    fragment CatProfileFields on Cat {
  id
  name
  sex
  birthDate
  birthDatePrecision
  breed
  adoptedAt
  neuterStatus
  coatColor
  memorialDate
  profileImage {
    id
  }
}`) as unknown as TypedDocumentString<MemorializeCatMutation, MemorializeCatMutationVariables>;
export const RestoreCatFromMemorialDocument = new TypedDocumentString(`
    mutation RestoreCatFromMemorial($id: ID!) {
  restoreCatFromMemorial(id: $id) {
    cat {
      ...CatProfileFields
    }
  }
}
    fragment CatProfileFields on Cat {
  id
  name
  sex
  birthDate
  birthDatePrecision
  breed
  adoptedAt
  neuterStatus
  coatColor
  memorialDate
  profileImage {
    id
  }
}`) as unknown as TypedDocumentString<RestoreCatFromMemorialMutation, RestoreCatFromMemorialMutationVariables>;
export const DeleteCatDocument = new TypedDocumentString(`
    mutation DeleteCat($id: ID!) {
  deleteCat(id: $id)
}
    `) as unknown as TypedDocumentString<DeleteCatMutation, DeleteCatMutationVariables>;
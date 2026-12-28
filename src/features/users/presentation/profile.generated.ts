import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** 省略した項目は変えない */
export type UpdateViewerInput = {
  /** アイコンの画像。先に /api/media/uploads へ送った下書きの ID。null を指定すると外す */
  iconImageId?: string | null | undefined;
  name?: string | null | undefined;
};

export type ViewerProfileFieldsFragment = { id: string, name: string, iconImage: { id: string } | null };

export type EditProfilePageQueryVariables = Exact<{ [key: string]: never; }>;


export type EditProfilePageQuery = { viewer: { id: string, name: string, iconImage: { id: string } | null } };

export type UpdateViewerMutationVariables = Exact<{
  input: UpdateViewerInput;
}>;


export type UpdateViewerMutation = { updateViewer: { viewer: { id: string, name: string, iconImage: { id: string } | null }, mediaError: { message: string } | null } };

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
export const ViewerProfileFieldsFragmentDoc = new TypedDocumentString(`
    fragment ViewerProfileFields on Viewer {
  id
  name
  iconImage {
    id
  }
}
    `, {"fragmentName":"ViewerProfileFields"}) as unknown as TypedDocumentString<ViewerProfileFieldsFragment, unknown>;
export const EditProfilePageDocument = new TypedDocumentString(`
    query EditProfilePage {
  viewer {
    ...ViewerProfileFields
  }
}
    fragment ViewerProfileFields on Viewer {
  id
  name
  iconImage {
    id
  }
}`) as unknown as TypedDocumentString<EditProfilePageQuery, EditProfilePageQueryVariables>;
export const UpdateViewerDocument = new TypedDocumentString(`
    mutation UpdateViewer($input: UpdateViewerInput!) {
  updateViewer(input: $input) {
    viewer {
      ...ViewerProfileFields
    }
    mediaError {
      message
    }
  }
}
    fragment ViewerProfileFields on Viewer {
  id
  name
  iconImage {
    id
  }
}`) as unknown as TypedDocumentString<UpdateViewerMutation, UpdateViewerMutationVariables>;
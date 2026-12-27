import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type MediaKind =
  | 'IMAGE'
  | 'VIDEO';

export type MediaAssetFieldsFragment = { id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null };

export type DiscardPendingMediaMutationVariables = Exact<{
  id: string;
}>;


export type DiscardPendingMediaMutation = { discardPendingMedia: string };

export type DeleteMediaAssetMutationVariables = Exact<{
  id: string;
}>;


export type DeleteMediaAssetMutation = { deleteMediaAsset: string };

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
export const MediaAssetFieldsFragmentDoc = new TypedDocumentString(`
    fragment MediaAssetFields on MediaAsset {
  id
  kind
  mimeType
  url
  thumbnailUrl
  width
  height
}
    `, {"fragmentName":"MediaAssetFields"}) as unknown as TypedDocumentString<MediaAssetFieldsFragment, unknown>;
export const DiscardPendingMediaDocument = new TypedDocumentString(`
    mutation DiscardPendingMedia($id: ID!) {
  discardPendingMedia(id: $id)
}
    `) as unknown as TypedDocumentString<DiscardPendingMediaMutation, DiscardPendingMediaMutationVariables>;
export const DeleteMediaAssetDocument = new TypedDocumentString(`
    mutation DeleteMediaAsset($id: ID!) {
  deleteMediaAsset(id: $id)
}
    `) as unknown as TypedDocumentString<DeleteMediaAssetMutation, DeleteMediaAssetMutationVariables>;
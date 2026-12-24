import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type RecordChangeAction =
  | 'create'
  | 'update';

/** アイコンを見分けられる AI のアプリ */
export type RecordContributorApp =
  | 'claude'
  | 'gemini'
  | 'meta'
  | 'openai'
  | 'perplexity';

/** user=画面から、ai=AI との接続から、api=API から */
export type RecordContributorKind =
  | 'ai'
  | 'api'
  | 'user';

export type RecordContributionsFieldsFragment = { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> };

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
export const RecordContributionsFieldsFragmentDoc = new TypedDocumentString(`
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
}
    `, {"fragmentName":"RecordContributionsFields"}) as unknown as TypedDocumentString<RecordContributionsFieldsFragment, unknown>;
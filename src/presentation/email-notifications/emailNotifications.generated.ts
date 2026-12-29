import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type SetEmailNotificationEnabledMutationVariables = Exact<{
  isEnabled: boolean;
}>;


export type SetEmailNotificationEnabledMutation = { setEmailNotificationEnabled: { viewer: { id: string } } };

export type RequestTestEmailMutationVariables = Exact<{ [key: string]: never; }>;


export type RequestTestEmailMutation = { requestTestEmail: { scheduledAt: string } };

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

export const SetEmailNotificationEnabledDocument = new TypedDocumentString(`
    mutation SetEmailNotificationEnabled($isEnabled: Boolean!) {
  setEmailNotificationEnabled(isEnabled: $isEnabled) {
    viewer {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<SetEmailNotificationEnabledMutation, SetEmailNotificationEnabledMutationVariables>;
export const RequestTestEmailDocument = new TypedDocumentString(`
    mutation RequestTestEmail {
  requestTestEmail {
    scheduledAt
  }
}
    `) as unknown as TypedDocumentString<RequestTestEmailMutation, RequestTestEmailMutationVariables>;
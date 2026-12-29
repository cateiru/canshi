import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** ブラウザの PushManager.subscribe() の結果 */
export type SubscribeToPushInput = {
  auth: string;
  /** ブラウザの PushSubscription の endpoint */
  endpoint: string;
  p256dh: string;
  /** 500 文字以内 */
  userAgent?: string | null | undefined;
};

export type SubscribeToPushMutationVariables = Exact<{
  input: SubscribeToPushInput;
}>;


export type SubscribeToPushMutation = { subscribeToPush: { viewer: { id: string } } };

export type UnsubscribeFromPushMutationVariables = Exact<{
  endpoint: string;
}>;


export type UnsubscribeFromPushMutation = { unsubscribeFromPush: string };

export type RequestTestPushMutationVariables = Exact<{
  endpoint: string;
}>;


export type RequestTestPushMutation = { requestTestPush: { scheduledAt: string } };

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

export const SubscribeToPushDocument = new TypedDocumentString(`
    mutation SubscribeToPush($input: SubscribeToPushInput!) {
  subscribeToPush(input: $input) {
    viewer {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<SubscribeToPushMutation, SubscribeToPushMutationVariables>;
export const UnsubscribeFromPushDocument = new TypedDocumentString(`
    mutation UnsubscribeFromPush($endpoint: String!) {
  unsubscribeFromPush(endpoint: $endpoint)
}
    `) as unknown as TypedDocumentString<UnsubscribeFromPushMutation, UnsubscribeFromPushMutationVariables>;
export const RequestTestPushDocument = new TypedDocumentString(`
    mutation RequestTestPush($endpoint: String!) {
  requestTestPush(endpoint: $endpoint) {
    scheduledAt
  }
}
    `) as unknown as TypedDocumentString<RequestTestPushMutation, RequestTestPushMutationVariables>;
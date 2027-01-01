import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type AccountSettingsPageQueryVariables = Exact<{ [key: string]: never; }>;


export type AccountSettingsPageQuery = { viewer: { id: string, name: string, iconImage: { id: string } | null, loginSessions: Array<{ id: string, deviceName: string, isCurrent: boolean, lastAccessedAt: string }> } };

export type LogoutMutationVariables = Exact<{ [key: string]: never; }>;


export type LogoutMutation = { logout: { redirectTo: string | null } };

export type LogoutAllDevicesMutationVariables = Exact<{ [key: string]: never; }>;


export type LogoutAllDevicesMutation = { logoutAllDevices: { redirectTo: string | null } };

export type LogoutSessionMutationVariables = Exact<{
  id: string;
}>;


export type LogoutSessionMutation = { logoutSession: { isCurrent: boolean } };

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

export const AccountSettingsPageDocument = new TypedDocumentString(`
    query AccountSettingsPage {
  viewer {
    id
    name
    iconImage {
      id
    }
    loginSessions {
      id
      deviceName
      isCurrent
      lastAccessedAt
    }
  }
}
    `) as unknown as TypedDocumentString<AccountSettingsPageQuery, AccountSettingsPageQueryVariables>;
export const LogoutDocument = new TypedDocumentString(`
    mutation Logout {
  logout {
    redirectTo
  }
}
    `) as unknown as TypedDocumentString<LogoutMutation, LogoutMutationVariables>;
export const LogoutAllDevicesDocument = new TypedDocumentString(`
    mutation LogoutAllDevices {
  logoutAllDevices {
    redirectTo
  }
}
    `) as unknown as TypedDocumentString<LogoutAllDevicesMutation, LogoutAllDevicesMutationVariables>;
export const LogoutSessionDocument = new TypedDocumentString(`
    mutation LogoutSession($id: ID!) {
  logoutSession(id: $id) {
    isCurrent
  }
}
    `) as unknown as TypedDocumentString<LogoutSessionMutation, LogoutSessionMutationVariables>;
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateHouseholdInput = {
  /** 50 文字以内 */
  name: string;
};

/** VALID=参加できる、MEMBER=すでにその家のメンバー、INVALID=使えない（存在しない・期限切れ・使用済み・無効化済みのどれかは区別しない） */
export type HouseholdInvitationStatus =
  | 'INVALID'
  | 'MEMBER'
  | 'VALID';

/** 家での権限。OWNER（家ごとに 1 人）だけが、家の名前・メンバー・招待を変えられる */
export type HouseholdRole =
  | 'MEMBER'
  | 'OWNER';

/** 省略した項目は変えない */
export type UpdateHouseholdInput = {
  /** 50 文字以内 */
  name?: string | null | undefined;
};

export type HouseholdsPageQueryVariables = Exact<{ [key: string]: never; }>;


export type HouseholdsPageQuery = { households: Array<{ id: string, name: string, viewerRole: HouseholdRole, members: Array<{ userId: string }>, cats: Array<{ id: string }> }> };

export type HouseholdPageQueryVariables = Exact<{
  id: string;
}>;


export type HouseholdPageQuery = { viewer: { id: string }, household: { id: string, name: string, viewerRole: HouseholdRole, members: Array<{ userId: string, name: string, iconMediaAssetId: string | null, role: HouseholdRole }>, invitations: Array<{ id: string, createdByName: string, expiresAt: string, createdAt: string }> | null, cats: Array<{ id: string }> } | null };

export type HouseholdInvitationPageQueryVariables = Exact<{
  token: string;
}>;


export type HouseholdInvitationPageQuery = { viewer: { id: string, name: string, iconImage: { id: string } | null }, householdInvitation: { status: HouseholdInvitationStatus, householdId: string | null, householdName: string | null, createdByName: string | null, createdByIconUrl: string | null, expiresAt: string | null } };

export type CreateHouseholdMutationVariables = Exact<{
  input: CreateHouseholdInput;
}>;


export type CreateHouseholdMutation = { createHousehold: { household: { id: string, name: string } } };

export type UpdateHouseholdMutationVariables = Exact<{
  id: string;
  input: UpdateHouseholdInput;
}>;


export type UpdateHouseholdMutation = { updateHousehold: { household: { id: string, name: string } } };

export type DeleteHouseholdMutationVariables = Exact<{
  id: string;
}>;


export type DeleteHouseholdMutation = { deleteHousehold: string };

export type RemoveHouseholdMemberMutationVariables = Exact<{
  householdId: string;
  userId: string;
}>;


export type RemoveHouseholdMemberMutation = { removeHouseholdMember: { household: { id: string } } };

export type TransferHouseholdOwnershipMutationVariables = Exact<{
  householdId: string;
  userId: string;
}>;


export type TransferHouseholdOwnershipMutation = { transferHouseholdOwnership: { household: { id: string, viewerRole: HouseholdRole } } };

export type LeaveHouseholdMutationVariables = Exact<{
  id: string;
}>;


export type LeaveHouseholdMutation = { leaveHousehold: string };

export type CreateHouseholdInvitationMutationVariables = Exact<{
  householdId: string;
}>;


export type CreateHouseholdInvitationMutation = { createHouseholdInvitation: { path: string, expiresAt: string } };

export type RevokeHouseholdInvitationMutationVariables = Exact<{
  householdId: string;
  id: string;
}>;


export type RevokeHouseholdInvitationMutation = { revokeHouseholdInvitation: string };

export type AcceptHouseholdInvitationMutationVariables = Exact<{
  token: string;
}>;


export type AcceptHouseholdInvitationMutation = { acceptHouseholdInvitation: { household: { id: string, name: string } } };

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

export const HouseholdsPageDocument = new TypedDocumentString(`
    query HouseholdsPage {
  households {
    id
    name
    viewerRole
    members {
      userId
    }
    cats {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<HouseholdsPageQuery, HouseholdsPageQueryVariables>;
export const HouseholdPageDocument = new TypedDocumentString(`
    query HouseholdPage($id: ID!) {
  viewer {
    id
  }
  household(id: $id) {
    id
    name
    viewerRole
    members {
      userId
      name
      iconMediaAssetId
      role
    }
    invitations {
      id
      createdByName
      expiresAt
      createdAt
    }
    cats {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<HouseholdPageQuery, HouseholdPageQueryVariables>;
export const HouseholdInvitationPageDocument = new TypedDocumentString(`
    query HouseholdInvitationPage($token: String!) {
  viewer {
    id
    name
    iconImage {
      id
    }
  }
  householdInvitation(token: $token) {
    status
    householdId
    householdName
    createdByName
    createdByIconUrl
    expiresAt
  }
}
    `) as unknown as TypedDocumentString<HouseholdInvitationPageQuery, HouseholdInvitationPageQueryVariables>;
export const CreateHouseholdDocument = new TypedDocumentString(`
    mutation CreateHousehold($input: CreateHouseholdInput!) {
  createHousehold(input: $input) {
    household {
      id
      name
    }
  }
}
    `) as unknown as TypedDocumentString<CreateHouseholdMutation, CreateHouseholdMutationVariables>;
export const UpdateHouseholdDocument = new TypedDocumentString(`
    mutation UpdateHousehold($id: ID!, $input: UpdateHouseholdInput!) {
  updateHousehold(id: $id, input: $input) {
    household {
      id
      name
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateHouseholdMutation, UpdateHouseholdMutationVariables>;
export const DeleteHouseholdDocument = new TypedDocumentString(`
    mutation DeleteHousehold($id: ID!) {
  deleteHousehold(id: $id)
}
    `) as unknown as TypedDocumentString<DeleteHouseholdMutation, DeleteHouseholdMutationVariables>;
export const RemoveHouseholdMemberDocument = new TypedDocumentString(`
    mutation RemoveHouseholdMember($householdId: ID!, $userId: ID!) {
  removeHouseholdMember(householdId: $householdId, userId: $userId) {
    household {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<RemoveHouseholdMemberMutation, RemoveHouseholdMemberMutationVariables>;
export const TransferHouseholdOwnershipDocument = new TypedDocumentString(`
    mutation TransferHouseholdOwnership($householdId: ID!, $userId: ID!) {
  transferHouseholdOwnership(householdId: $householdId, userId: $userId) {
    household {
      id
      viewerRole
    }
  }
}
    `) as unknown as TypedDocumentString<TransferHouseholdOwnershipMutation, TransferHouseholdOwnershipMutationVariables>;
export const LeaveHouseholdDocument = new TypedDocumentString(`
    mutation LeaveHousehold($id: ID!) {
  leaveHousehold(id: $id)
}
    `) as unknown as TypedDocumentString<LeaveHouseholdMutation, LeaveHouseholdMutationVariables>;
export const CreateHouseholdInvitationDocument = new TypedDocumentString(`
    mutation CreateHouseholdInvitation($householdId: ID!) {
  createHouseholdInvitation(householdId: $householdId) {
    path
    expiresAt
  }
}
    `) as unknown as TypedDocumentString<CreateHouseholdInvitationMutation, CreateHouseholdInvitationMutationVariables>;
export const RevokeHouseholdInvitationDocument = new TypedDocumentString(`
    mutation RevokeHouseholdInvitation($householdId: ID!, $id: ID!) {
  revokeHouseholdInvitation(householdId: $householdId, id: $id)
}
    `) as unknown as TypedDocumentString<RevokeHouseholdInvitationMutation, RevokeHouseholdInvitationMutationVariables>;
export const AcceptHouseholdInvitationDocument = new TypedDocumentString(`
    mutation AcceptHouseholdInvitation($token: String!) {
  acceptHouseholdInvitation(token: $token) {
    household {
      id
      name
    }
  }
}
    `) as unknown as TypedDocumentString<AcceptHouseholdInvitationMutation, AcceptHouseholdInvitationMutationVariables>;
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** アカウントを削除したときの家の扱い。DELETE はほかに誰もいない家で、ねこ・記録ごと削除する。TRANSFER は自分がオーナーで、ほかのメンバーがいる家で、選んだ人がオーナーを引き継ぐ。LEAVE はほかの人がオーナーの家で、メンバーから外れるだけ */
export type AccountDeletionAction =
  | 'DELETE'
  | 'LEAVE'
  | 'TRANSFER';

export type DeleteAccountInput = {
  /** TRANSFER の家ごとに 1 人。なければ空にする */
  successors: Array<HouseholdSuccessorInput>;
  /** 確かめてもらった AccountDeletionPlan.version */
  version: string;
};

/** 家を引き継ぐ人 */
export type HouseholdSuccessorInput = {
  householdId: string;
  /** successorCandidates の userId */
  userId: string;
};

export type DeleteAccountPageQueryVariables = Exact<{ [key: string]: never; }>;


export type DeleteAccountPageQuery = { viewer: { id: string, accountDeletion: { version: string, households: Array<{ action: AccountDeletionAction, household: { id: string, name: string, cats: Array<{ id: string }> }, successorCandidates: Array<{ userId: string, name: string }> }> } } };

export type AccountDeletionAvailabilityQueryVariables = Exact<{ [key: string]: never; }>;


export type AccountDeletionAvailabilityQuery = { viewer: { id: string, accountDeletion: { version: string } } };

export type DeleteAccountMutationVariables = Exact<{
  input: DeleteAccountInput;
}>;


export type DeleteAccountMutation = { deleteAccount: { redirectTo: string } };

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

export const DeleteAccountPageDocument = new TypedDocumentString(`
    query DeleteAccountPage {
  viewer {
    id
    accountDeletion {
      version
      households {
        action
        household {
          id
          name
          cats {
            id
          }
        }
        successorCandidates {
          userId
          name
        }
      }
    }
  }
}
    `) as unknown as TypedDocumentString<DeleteAccountPageQuery, DeleteAccountPageQueryVariables>;
export const AccountDeletionAvailabilityDocument = new TypedDocumentString(`
    query AccountDeletionAvailability {
  viewer {
    id
    accountDeletion {
      version
    }
  }
}
    `) as unknown as TypedDocumentString<AccountDeletionAvailabilityQuery, AccountDeletionAvailabilityQueryVariables>;
export const DeleteAccountDocument = new TypedDocumentString(`
    mutation DeleteAccount($input: DeleteAccountInput!) {
  deleteAccount(input: $input) {
    redirectTo
  }
}
    `) as unknown as TypedDocumentString<DeleteAccountMutation, DeleteAccountMutationVariables>;
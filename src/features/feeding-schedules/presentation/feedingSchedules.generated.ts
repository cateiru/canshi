import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateFeedingScheduleInput = {
  householdId: string;
  /** 時間になったときに、家のメンバーへお知らせする */
  notifyAtTime?: boolean;
  /** 時間を過ぎてもごはんの記録がないときに、家のメンバーへ確認のお知らせをする */
  remindIfNotRecorded?: boolean;
  /** 15 分刻みの時刻。同じ家に同じ時刻は 1 つだけ */
  time: string;
};

/** 省略した項目は変えない。時刻は変えられないため、変えるときは削除して追加し直す */
export type UpdateFeedingScheduleInput = {
  /** 時間になったときに、家のメンバーへお知らせする */
  notifyAtTime?: boolean | null | undefined;
  /** 時間を過ぎてもごはんの記録がないときに、家のメンバーへ確認のお知らせをする */
  remindIfNotRecorded?: boolean | null | undefined;
};

export type FeedingSchedulesPageQueryVariables = Exact<{
  householdId: string;
}>;


export type FeedingSchedulesPageQuery = { household: { id: string, name: string, feedingSchedules: Array<{ id: string, time: string, notifyAtTime: boolean, remindIfNotRecorded: boolean }> } | null };

export type CreateFeedingScheduleMutationVariables = Exact<{
  input: CreateFeedingScheduleInput;
}>;


export type CreateFeedingScheduleMutation = { createFeedingSchedule: { feedingSchedule: { id: string } } };

export type UpdateFeedingScheduleMutationVariables = Exact<{
  id: string;
  input: UpdateFeedingScheduleInput;
}>;


export type UpdateFeedingScheduleMutation = { updateFeedingSchedule: { feedingSchedule: { id: string, time: string, notifyAtTime: boolean, remindIfNotRecorded: boolean } } };

export type DeleteFeedingScheduleMutationVariables = Exact<{
  id: string;
}>;


export type DeleteFeedingScheduleMutation = { deleteFeedingSchedule: string };

export type FeedingScheduleFieldsFragment = { id: string, time: string, notifyAtTime: boolean, remindIfNotRecorded: boolean };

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
export const FeedingScheduleFieldsFragmentDoc = new TypedDocumentString(`
    fragment FeedingScheduleFields on FeedingSchedule {
  id
  time
  notifyAtTime
  remindIfNotRecorded
}
    `, {"fragmentName":"FeedingScheduleFields"}) as unknown as TypedDocumentString<FeedingScheduleFieldsFragment, unknown>;
export const FeedingSchedulesPageDocument = new TypedDocumentString(`
    query FeedingSchedulesPage($householdId: ID!) {
  household(id: $householdId) {
    id
    name
    feedingSchedules {
      ...FeedingScheduleFields
    }
  }
}
    fragment FeedingScheduleFields on FeedingSchedule {
  id
  time
  notifyAtTime
  remindIfNotRecorded
}`) as unknown as TypedDocumentString<FeedingSchedulesPageQuery, FeedingSchedulesPageQueryVariables>;
export const CreateFeedingScheduleDocument = new TypedDocumentString(`
    mutation CreateFeedingSchedule($input: CreateFeedingScheduleInput!) {
  createFeedingSchedule(input: $input) {
    feedingSchedule {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<CreateFeedingScheduleMutation, CreateFeedingScheduleMutationVariables>;
export const UpdateFeedingScheduleDocument = new TypedDocumentString(`
    mutation UpdateFeedingSchedule($id: ID!, $input: UpdateFeedingScheduleInput!) {
  updateFeedingSchedule(id: $id, input: $input) {
    feedingSchedule {
      ...FeedingScheduleFields
    }
  }
}
    fragment FeedingScheduleFields on FeedingSchedule {
  id
  time
  notifyAtTime
  remindIfNotRecorded
}`) as unknown as TypedDocumentString<UpdateFeedingScheduleMutation, UpdateFeedingScheduleMutationVariables>;
export const DeleteFeedingScheduleDocument = new TypedDocumentString(`
    mutation DeleteFeedingSchedule($id: ID!) {
  deleteFeedingSchedule(id: $id)
}
    `) as unknown as TypedDocumentString<DeleteFeedingScheduleMutation, DeleteFeedingScheduleMutationVariables>;
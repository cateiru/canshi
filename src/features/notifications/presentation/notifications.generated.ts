import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** 通知の種類。BIRTHDAY_YEARLY は誕生日、BIRTHDAY_HALF_YEAR は半年ごとの節目、DAYS_MILESTONE は生後 100 日ごとの節目、SHAMPOO_ELAPSED はシャンプーの時期、WEIGHT_MEASUREMENT は体重測定の時期、CLEANING_DUE は掃除の予定、SYMPTOM_ONGOING は症状が続いているかの確認、FEEDING_TIME はごはんの時間、FEEDING_NOT_RECORDED はごはんの記録がないときの確認、INQUIRY_REPLIED はお問い合わせへの返信、ANNOUNCEMENT は運営からのお知らせ */
export type NotificationKind =
  | 'ANNOUNCEMENT'
  | 'BIRTHDAY_HALF_YEAR'
  | 'BIRTHDAY_YEARLY'
  | 'CLEANING_DUE'
  | 'DAYS_MILESTONE'
  | 'FEEDING_NOT_RECORDED'
  | 'FEEDING_TIME'
  | 'INQUIRY_REPLIED'
  | 'SHAMPOO_ELAPSED'
  | 'SYMPTOM_ONGOING'
  | 'WEIGHT_MEASUREMENT';

/** 通知の状態。PENDING は未対応、SNOOZED は延期中（snoozedUntil になると PENDING になる）、DONE は完了、DISMISSED は無視 */
export type NotificationStatus =
  | 'DISMISSED'
  | 'DONE'
  | 'PENDING'
  | 'SNOOZED';

export type NotificationCardFieldsFragment = { id: string, kind: NotificationKind, title: string, body: string, url: string, dueDate: string, status: NotificationStatus, isRead: boolean };

export type NotificationsPageQueryVariables = Exact<{
  catId?: string | null | undefined;
  after?: string | null | undefined;
  before?: string | null | undefined;
}>;


export type NotificationsPageQuery = { viewer: { id: string, pendingNotifications: { totalCount: number, edges: Array<{ node: { id: string, kind: NotificationKind, title: string, body: string, url: string, dueDate: string, status: NotificationStatus, isRead: boolean } }>, pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null } }, resolvedNotifications: { edges: Array<{ node: { id: string, kind: NotificationKind, title: string, body: string, url: string, dueDate: string, status: NotificationStatus, isRead: boolean } }> } }, cats: Array<{ id: string, name: string }> };

export type MarkNotificationsReadMutationVariables = Exact<{
  ids: Array<string> | string;
}>;


export type MarkNotificationsReadMutation = { markNotificationsRead: { notifications: Array<{ id: string, isRead: boolean }> } };

export type MarkNotificationDoneMutationVariables = Exact<{
  id: string;
}>;


export type MarkNotificationDoneMutation = { markNotificationDone: { notification: { id: string, status: NotificationStatus } } };

export type MarkCleaningNotificationDoneMutationVariables = Exact<{
  id: string;
}>;


export type MarkCleaningNotificationDoneMutation = { markCleaningNotificationDone: { notification: { id: string, status: NotificationStatus } } };

export type ResolveSymptomNotificationMutationVariables = Exact<{
  id: string;
}>;


export type ResolveSymptomNotificationMutation = { resolveSymptomNotification: { notification: { id: string, status: NotificationStatus } } };

export type DismissNotificationMutationVariables = Exact<{
  id: string;
}>;


export type DismissNotificationMutation = { dismissNotification: { notification: { id: string, status: NotificationStatus } } };

export type SnoozeNotificationMutationVariables = Exact<{
  id: string;
  days: number;
}>;


export type SnoozeNotificationMutation = { snoozeNotification: { notification: { id: string, status: NotificationStatus } } };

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
export const NotificationCardFieldsFragmentDoc = new TypedDocumentString(`
    fragment NotificationCardFields on Notification {
  id
  kind
  title
  body
  url
  dueDate
  status
  isRead
}
    `, {"fragmentName":"NotificationCardFields"}) as unknown as TypedDocumentString<NotificationCardFieldsFragment, unknown>;
export const NotificationsPageDocument = new TypedDocumentString(`
    query NotificationsPage($catId: ID, $after: String, $before: String) {
  viewer {
    id
    pendingNotifications(catId: $catId, after: $after, before: $before) {
      totalCount
      edges {
        node {
          ...NotificationCardFields
        }
      }
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
    }
    resolvedNotifications(catId: $catId, first: 50) {
      edges {
        node {
          ...NotificationCardFields
        }
      }
    }
  }
  cats {
    id
    name
  }
}
    fragment NotificationCardFields on Notification {
  id
  kind
  title
  body
  url
  dueDate
  status
  isRead
}`) as unknown as TypedDocumentString<NotificationsPageQuery, NotificationsPageQueryVariables>;
export const MarkNotificationsReadDocument = new TypedDocumentString(`
    mutation MarkNotificationsRead($ids: [ID!]!) {
  markNotificationsRead(ids: $ids) {
    notifications {
      id
      isRead
    }
  }
}
    `) as unknown as TypedDocumentString<MarkNotificationsReadMutation, MarkNotificationsReadMutationVariables>;
export const MarkNotificationDoneDocument = new TypedDocumentString(`
    mutation MarkNotificationDone($id: ID!) {
  markNotificationDone(id: $id) {
    notification {
      id
      status
    }
  }
}
    `) as unknown as TypedDocumentString<MarkNotificationDoneMutation, MarkNotificationDoneMutationVariables>;
export const MarkCleaningNotificationDoneDocument = new TypedDocumentString(`
    mutation MarkCleaningNotificationDone($id: ID!) {
  markCleaningNotificationDone(id: $id) {
    notification {
      id
      status
    }
  }
}
    `) as unknown as TypedDocumentString<MarkCleaningNotificationDoneMutation, MarkCleaningNotificationDoneMutationVariables>;
export const ResolveSymptomNotificationDocument = new TypedDocumentString(`
    mutation ResolveSymptomNotification($id: ID!) {
  resolveSymptomNotification(id: $id) {
    notification {
      id
      status
    }
  }
}
    `) as unknown as TypedDocumentString<ResolveSymptomNotificationMutation, ResolveSymptomNotificationMutationVariables>;
export const DismissNotificationDocument = new TypedDocumentString(`
    mutation DismissNotification($id: ID!) {
  dismissNotification(id: $id) {
    notification {
      id
      status
    }
  }
}
    `) as unknown as TypedDocumentString<DismissNotificationMutation, DismissNotificationMutationVariables>;
export const SnoozeNotificationDocument = new TypedDocumentString(`
    mutation SnoozeNotification($id: ID!, $days: Int!) {
  snoozeNotification(id: $id, days: $days) {
    notification {
      id
      status
    }
  }
}
    `) as unknown as TypedDocumentString<SnoozeNotificationMutation, SnoozeNotificationMutationVariables>;
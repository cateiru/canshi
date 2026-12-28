import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CalendarFeedSettingsPageQueryVariables = Exact<{ [key: string]: never; }>;


export type CalendarFeedSettingsPageQuery = { viewer: { id: string, calendarFeed: { id: string, issuedAt: string, lastAccessedAt: string | null } | null } };

export type IssueCalendarFeedMutationVariables = Exact<{ [key: string]: never; }>;


export type IssueCalendarFeedMutation = { issueCalendarFeed: { url: string, calendarFeed: { id: string } } };

export type DeleteCalendarFeedMutationVariables = Exact<{ [key: string]: never; }>;


export type DeleteCalendarFeedMutation = { deleteCalendarFeed: boolean };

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

export const CalendarFeedSettingsPageDocument = new TypedDocumentString(`
    query CalendarFeedSettingsPage {
  viewer {
    id
    calendarFeed {
      id
      issuedAt
      lastAccessedAt
    }
  }
}
    `) as unknown as TypedDocumentString<CalendarFeedSettingsPageQuery, CalendarFeedSettingsPageQueryVariables>;
export const IssueCalendarFeedDocument = new TypedDocumentString(`
    mutation IssueCalendarFeed {
  issueCalendarFeed {
    calendarFeed {
      id
    }
    url
  }
}
    `) as unknown as TypedDocumentString<IssueCalendarFeedMutation, IssueCalendarFeedMutationVariables>;
export const DeleteCalendarFeedDocument = new TypedDocumentString(`
    mutation DeleteCalendarFeed {
  deleteCalendarFeed
}
    `) as unknown as TypedDocumentString<DeleteCalendarFeedMutation, DeleteCalendarFeedMutationVariables>;
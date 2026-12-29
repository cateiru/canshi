import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** お問い合わせを終えた状態。RESOLVED は解決済み、CLOSED はクローズ */
export type InquiryClosedStatus =
  | 'CLOSED'
  | 'RESOLVED';

export type InquiryMessageInput = {
  /** 2000 文字以内 */
  body: string;
};

/** USER はお問い合わせたユーザー（あなた）、ADMIN は運営（CANSHI） */
export type InquirySender =
  | 'ADMIN'
  | 'USER';

/** お問い合わせの状態。AWAITING は CANSHI の返信待ち、REPLIED は返信あり、RESOLVED は解決済み、CLOSED はクローズ。RESOLVED・CLOSED には、続きを送れない */
export type InquiryStatus =
  | 'AWAITING'
  | 'CLOSED'
  | 'REPLIED'
  | 'RESOLVED';

export type InquirySummaryFieldsFragment = { id: string, summary: string, status: InquiryStatus, lastMessageAt: string };

export type InquiryDetailFieldsFragment = { id: string, status: InquiryStatus, createdAt: string, closedAt: string | null, closedBy: InquirySender | null, messages: Array<{ id: string, sender: InquirySender, body: string, sentAt: string }> };

export type InquiriesPageQueryVariables = Exact<{
  after?: string | null | undefined;
  before?: string | null | undefined;
}>;


export type InquiriesPageQuery = { viewer: { id: string, inquiries: { edges: Array<{ node: { id: string, summary: string, status: InquiryStatus, lastMessageAt: string } }>, pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null } } } };

export type InquiryPageQueryVariables = Exact<{
  id: string;
}>;


export type InquiryPageQuery = { inquiry: { id: string, status: InquiryStatus, createdAt: string, closedAt: string | null, closedBy: InquirySender | null, messages: Array<{ id: string, sender: InquirySender, body: string, sentAt: string }> } };

export type CreateInquiryMutationVariables = Exact<{
  input: InquiryMessageInput;
}>;


export type CreateInquiryMutation = { createInquiry: { inquiry: { id: string } } };

export type SendInquiryMessageMutationVariables = Exact<{
  id: string;
  input: InquiryMessageInput;
}>;


export type SendInquiryMessageMutation = { sendInquiryMessage: { inquiry: { id: string, summary: string, status: InquiryStatus, lastMessageAt: string, createdAt: string, closedAt: string | null, closedBy: InquirySender | null, messages: Array<{ id: string, sender: InquirySender, body: string, sentAt: string }> } } };

export type CloseInquiryMutationVariables = Exact<{
  id: string;
  status: InquiryClosedStatus;
}>;


export type CloseInquiryMutation = { closeInquiry: { inquiry: { id: string, summary: string, status: InquiryStatus, lastMessageAt: string, createdAt: string, closedAt: string | null, closedBy: InquirySender | null, messages: Array<{ id: string, sender: InquirySender, body: string, sentAt: string }> } } };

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
export const InquirySummaryFieldsFragmentDoc = new TypedDocumentString(`
    fragment InquirySummaryFields on Inquiry {
  id
  summary
  status
  lastMessageAt
}
    `, {"fragmentName":"InquirySummaryFields"}) as unknown as TypedDocumentString<InquirySummaryFieldsFragment, unknown>;
export const InquiryDetailFieldsFragmentDoc = new TypedDocumentString(`
    fragment InquiryDetailFields on Inquiry {
  id
  status
  createdAt
  closedAt
  closedBy
  messages {
    id
    sender
    body
    sentAt
  }
}
    `, {"fragmentName":"InquiryDetailFields"}) as unknown as TypedDocumentString<InquiryDetailFieldsFragment, unknown>;
export const InquiriesPageDocument = new TypedDocumentString(`
    query InquiriesPage($after: String, $before: String) {
  viewer {
    id
    inquiries(after: $after, before: $before) {
      edges {
        node {
          ...InquirySummaryFields
        }
      }
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
    }
  }
}
    fragment InquirySummaryFields on Inquiry {
  id
  summary
  status
  lastMessageAt
}`) as unknown as TypedDocumentString<InquiriesPageQuery, InquiriesPageQueryVariables>;
export const InquiryPageDocument = new TypedDocumentString(`
    query InquiryPage($id: ID!) {
  inquiry(id: $id) {
    ...InquiryDetailFields
  }
}
    fragment InquiryDetailFields on Inquiry {
  id
  status
  createdAt
  closedAt
  closedBy
  messages {
    id
    sender
    body
    sentAt
  }
}`) as unknown as TypedDocumentString<InquiryPageQuery, InquiryPageQueryVariables>;
export const CreateInquiryDocument = new TypedDocumentString(`
    mutation CreateInquiry($input: InquiryMessageInput!) {
  createInquiry(input: $input) {
    inquiry {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<CreateInquiryMutation, CreateInquiryMutationVariables>;
export const SendInquiryMessageDocument = new TypedDocumentString(`
    mutation SendInquiryMessage($id: ID!, $input: InquiryMessageInput!) {
  sendInquiryMessage(id: $id, input: $input) {
    inquiry {
      ...InquirySummaryFields
      ...InquiryDetailFields
    }
  }
}
    fragment InquirySummaryFields on Inquiry {
  id
  summary
  status
  lastMessageAt
}
fragment InquiryDetailFields on Inquiry {
  id
  status
  createdAt
  closedAt
  closedBy
  messages {
    id
    sender
    body
    sentAt
  }
}`) as unknown as TypedDocumentString<SendInquiryMessageMutation, SendInquiryMessageMutationVariables>;
export const CloseInquiryDocument = new TypedDocumentString(`
    mutation CloseInquiry($id: ID!, $status: InquiryClosedStatus!) {
  closeInquiry(id: $id, status: $status) {
    inquiry {
      ...InquirySummaryFields
      ...InquiryDetailFields
    }
  }
}
    fragment InquirySummaryFields on Inquiry {
  id
  summary
  status
  lastMessageAt
}
fragment InquiryDetailFields on Inquiry {
  id
  status
  createdAt
  closedAt
  closedBy
  messages {
    id
    sender
    body
    sentAt
  }
}`) as unknown as TypedDocumentString<CloseInquiryMutation, CloseInquiryMutationVariables>;
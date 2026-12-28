import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** TOO_LARGE はファイルが大きすぎる（写真・動画を含めないか、記録の種類を減らす）、ERROR はそれ以外 */
export type RecordExportFailureReason =
  | 'ERROR'
  | 'TOO_LARGE';

/** RUNNING は処理中 */
export type RecordExportStatus =
  | 'COMPLETED'
  | 'FAILED'
  | 'RUNNING';

/** 出力できる記録の種類。MEDICATION は、服薬予定と投薬の記録の両方 */
export type RecordExportType =
  | 'BRUSHING'
  | 'CLEANING'
  | 'EXPENSE'
  | 'FEEDING'
  | 'HOSPITAL_VISIT'
  | 'MEDICATION'
  | 'MEMO'
  | 'POOP'
  | 'SHAMPOO'
  | 'SYMPTOM'
  | 'VOMIT'
  | 'WATER'
  | 'WEIGHT';

export type RequestRecordExportInput = {
  householdId: string;
  /** 写真・動画を含めるか */
  includeMedia?: boolean | null | undefined;
  /** 1 つ以上 */
  recordTypes: Array<RecordExportType>;
};

export type RecordExportsPageQueryVariables = Exact<{
  householdId: string;
}>;


export type RecordExportsPageQuery = { household: { id: string, name: string, recordExports: Array<{ id: string, recordTypes: Array<RecordExportType>, includeMedia: boolean, status: RecordExportStatus, failureReason: RecordExportFailureReason | null, sizeBytes: number | null, downloadUrl: string | null, requestedByName: string, requestedAt: string }> } | null };

export type RecordExportFieldsFragment = { id: string, recordTypes: Array<RecordExportType>, includeMedia: boolean, status: RecordExportStatus, failureReason: RecordExportFailureReason | null, sizeBytes: number | null, downloadUrl: string | null, requestedByName: string, requestedAt: string };

export type RequestRecordExportMutationVariables = Exact<{
  input: RequestRecordExportInput;
}>;


export type RequestRecordExportMutation = { requestRecordExport: { recordExport: { id: string, status: RecordExportStatus } } };

export type DeleteRecordExportMutationVariables = Exact<{
  householdId: string;
  id: string;
}>;


export type DeleteRecordExportMutation = { deleteRecordExport: string };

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
export const RecordExportFieldsFragmentDoc = new TypedDocumentString(`
    fragment RecordExportFields on RecordExport {
  id
  recordTypes
  includeMedia
  status
  failureReason
  sizeBytes
  downloadUrl
  requestedByName
  requestedAt
}
    `, {"fragmentName":"RecordExportFields"}) as unknown as TypedDocumentString<RecordExportFieldsFragment, unknown>;
export const RecordExportsPageDocument = new TypedDocumentString(`
    query RecordExportsPage($householdId: ID!) {
  household(id: $householdId) {
    id
    name
    recordExports {
      ...RecordExportFields
    }
  }
}
    fragment RecordExportFields on RecordExport {
  id
  recordTypes
  includeMedia
  status
  failureReason
  sizeBytes
  downloadUrl
  requestedByName
  requestedAt
}`) as unknown as TypedDocumentString<RecordExportsPageQuery, RecordExportsPageQueryVariables>;
export const RequestRecordExportDocument = new TypedDocumentString(`
    mutation RequestRecordExport($input: RequestRecordExportInput!) {
  requestRecordExport(input: $input) {
    recordExport {
      id
      status
    }
  }
}
    `) as unknown as TypedDocumentString<RequestRecordExportMutation, RequestRecordExportMutationVariables>;
export const DeleteRecordExportDocument = new TypedDocumentString(`
    mutation DeleteRecordExport($householdId: ID!, $id: ID!) {
  deleteRecordExport(householdId: $householdId, id: $id)
}
    `) as unknown as TypedDocumentString<DeleteRecordExportMutation, DeleteRecordExportMutationVariables>;
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type HospitalVisitOptionFragment = { id: string, visitedDate: string, reason: string };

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
export const HospitalVisitOptionFragmentDoc = new TypedDocumentString(`
    fragment HospitalVisitOption on HospitalVisit {
  id
  visitedDate
  reason
}
    `, {"fragmentName":"HospitalVisitOption"}) as unknown as TypedDocumentString<HospitalVisitOptionFragment, unknown>;
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** 家での権限。OWNER（家ごとに 1 人）だけが、家の名前・メンバー・招待を変えられる */
export type HouseholdRole =
  | 'MEMBER'
  | 'OWNER';

export type HelpShortcutsQueryVariables = Exact<{ [key: string]: never; }>;


export type HelpShortcutsQuery = { households: Array<{ id: string, name: string, viewerRole: HouseholdRole }>, cats: Array<{ id: string, name: string, memorialDate: string | null }> };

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

export const HelpShortcutsDocument = new TypedDocumentString(`
    query HelpShortcuts {
  households {
    id
    name
    viewerRole
  }
  cats {
    id
    name
    memorialDate
  }
}
    `) as unknown as TypedDocumentString<HelpShortcutsQuery, HelpShortcutsQueryVariables>;
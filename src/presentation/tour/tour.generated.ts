import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type TourProgressQueryVariables = Exact<{ [key: string]: never; }>;


export type TourProgressQuery = { households: Array<{ id: string, foodProducts: Array<{ id: string }>, feedingSchedules: Array<{ id: string }>, feedingPresets: Array<{ id: string }> }>, cats: Array<{ id: string }> };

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

export const TourProgressDocument = new TypedDocumentString(`
    query TourProgress {
  households {
    id
    foodProducts {
      id
    }
    feedingSchedules {
      id
    }
    feedingPresets {
      id
    }
  }
  cats {
    id
  }
}
    `) as unknown as TypedDocumentString<TourProgressQuery, TourProgressQueryVariables>;
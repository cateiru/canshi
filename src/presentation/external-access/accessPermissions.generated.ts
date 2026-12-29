import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** 外部接続に、読み取り・書き込みを許可できる記録の種類 */
export type AccessRecordType =
  | 'BRUSHING'
  | 'CLEANING'
  | 'EXPENSE'
  | 'FEEDING'
  | 'HOSPITAL_VISIT'
  | 'MEDICATION_DOSE'
  | 'MEMO'
  | 'POOP'
  | 'SHAMPOO'
  | 'SYMPTOM'
  | 'VOMIT'
  | 'WATER'
  | 'WEIGHT';

/** 外部接続に許可できる、共通のごはん商品の操作 */
export type CatalogAccessOperation =
  /** 共通のごはん商品：追加 */
  | 'CATALOG_FOOD_PRODUCT_CREATE'
  /** 共通のごはん商品：読む */
  | 'CATALOG_FOOD_PRODUCT_READ'
  /** 共通のごはん商品：編集 */
  | 'CATALOG_FOOD_PRODUCT_UPDATE';

/** 外部接続に、家ごとに許可できる操作 */
export type HouseholdAccessOperation =
  /** ねこのプロフィール：追加 */
  | 'CAT_CREATE'
  /** ねこの通知の設定：読む */
  | 'CAT_NOTIFICATION_READ'
  /** ねこの通知の設定：編集 */
  | 'CAT_NOTIFICATION_UPDATE'
  /** ねこのプロフィール：編集 */
  | 'CAT_UPDATE'
  /** ごはんのプリセット：追加 */
  | 'FEEDING_PRESET_CREATE'
  /** ごはんのプリセット：削除 */
  | 'FEEDING_PRESET_DELETE'
  /** ごはんのプリセット：読む */
  | 'FEEDING_PRESET_READ'
  /** ごはんのプリセット：編集 */
  | 'FEEDING_PRESET_UPDATE'
  /** ごはんの時間：追加 */
  | 'FEEDING_SCHEDULE_CREATE'
  /** ごはんの時間：削除 */
  | 'FEEDING_SCHEDULE_DELETE'
  /** ごはんの時間：読む */
  | 'FEEDING_SCHEDULE_READ'
  /** ごはんの時間：編集 */
  | 'FEEDING_SCHEDULE_UPDATE'
  /** ごはん商品：追加 */
  | 'FOOD_PRODUCT_CREATE'
  /** ごはん商品：読む */
  | 'FOOD_PRODUCT_READ'
  /** ごはん商品：編集 */
  | 'FOOD_PRODUCT_UPDATE'
  /** 家への招待：発行 */
  | 'HOUSEHOLD_INVITATION_CREATE'
  /** 家への招待：無効化 */
  | 'HOUSEHOLD_INVITATION_DELETE'
  /** 家への招待：読む */
  | 'HOUSEHOLD_INVITATION_READ'
  /** 家のメンバー：読む */
  | 'HOUSEHOLD_MEMBER_READ'
  /** 家のメンバー：編集 */
  | 'HOUSEHOLD_MEMBER_UPDATE'
  /** 家の名前：編集 */
  | 'HOUSEHOLD_UPDATE'
  /** メモのラベル：追加 */
  | 'MEMO_LABEL_CREATE'
  /** メモのラベル：削除 */
  | 'MEMO_LABEL_DELETE'
  /** メモのラベル：読む */
  | 'MEMO_LABEL_READ'
  /** メモのラベル：編集 */
  | 'MEMO_LABEL_UPDATE';

export type AccessPermissionFieldsFragment = { catalogOperations: Array<CatalogAccessOperation>, households: Array<{ householdId: string, operations: Array<HouseholdAccessOperation>, cats: Array<{ catId: string, readableRecordTypes: Array<AccessRecordType>, writableRecordTypes: Array<AccessRecordType> }> }> };

export type PermissionSubjectFieldsFragment = { viewer: { id: string, canAllowCatalogOperations: boolean }, households: Array<{ id: string, name: string, cats: Array<{ id: string, name: string, memorialDate: string | null }> }> };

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
export const AccessPermissionFieldsFragmentDoc = new TypedDocumentString(`
    fragment AccessPermissionFields on AccessPermissions {
  households {
    householdId
    operations
    cats {
      catId
      readableRecordTypes
      writableRecordTypes
    }
  }
  catalogOperations
}
    `, {"fragmentName":"AccessPermissionFields"}) as unknown as TypedDocumentString<AccessPermissionFieldsFragment, unknown>;
export const PermissionSubjectFieldsFragmentDoc = new TypedDocumentString(`
    fragment PermissionSubjectFields on Query {
  viewer {
    id
    canAllowCatalogOperations
  }
  households {
    id
    name
    cats {
      id
      name
      memorialDate
    }
  }
}
    `, {"fragmentName":"PermissionSubjectFields"}) as unknown as TypedDocumentString<PermissionSubjectFieldsFragment, unknown>;
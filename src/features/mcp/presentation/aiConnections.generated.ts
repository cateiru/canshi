import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** 外部接続に許可する範囲。前の範囲はすべて置き換わり、指定しなかったものは許可しない。所属していない家・参照できないねこは無視する */
export type AccessPermissionsInput = {
  /** Viewer.canAllowCatalogOperations が true のときだけ許可できる */
  catalogOperations?: Array<CatalogAccessOperation> | null | undefined;
  households: Array<HouseholdAccessPermissionsInput>;
};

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

/** 読み取りを許可するねこ。プロフィールと記念日を読み取れるようになる */
export type CatAccessPermissionsInput = {
  catId: string;
  readableRecordTypes?: Array<AccessRecordType> | null | undefined;
  /** 追加・編集を許可する記録。readableRecordTypes にもあるものだけを許可する。メモリーへ移したねこには許可できない */
  writableRecordTypes?: Array<AccessRecordType> | null | undefined;
};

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

/** 読み取りを許可する家 */
export type HouseholdAccessPermissionsInput = {
  /** この家のねこ */
  cats?: Array<CatAccessPermissionsInput> | null | undefined;
  householdId: string;
  operations?: Array<HouseholdAccessOperation> | null | undefined;
};

/** アイコンを見分けられる AI のアプリ */
export type RecordContributorApp =
  | 'CLAUDE'
  | 'GEMINI'
  | 'META'
  | 'OPENAI'
  | 'PERPLEXITY';

export type AiConnectionsPageQueryVariables = Exact<{ [key: string]: never; }>;


export type AiConnectionsPageQuery = { viewer: { id: string, aiConnections: Array<{ id: string, clientName: string | null, app: RecordContributorApp | null, destination: string | null, connectedAt: string, lastUsedAt: string | null }> } };

export type AiConnectionPageQueryVariables = Exact<{
  id: string;
}>;


export type AiConnectionPageQuery = { aiConnection: { id: string, clientName: string | null, app: RecordContributorApp | null, destination: string | null, connectedAt: string, lastUsedAt: string | null, permissions: { catalogOperations: Array<CatalogAccessOperation>, households: Array<{ householdId: string, operations: Array<HouseholdAccessOperation>, cats: Array<{ catId: string, readableRecordTypes: Array<AccessRecordType>, writableRecordTypes: Array<AccessRecordType> }> }> } }, viewer: { id: string, canAllowCatalogOperations: boolean }, households: Array<{ id: string, name: string, cats: Array<{ id: string, name: string, memorialDate: string | null }> }> };

export type AiConnectionFieldsFragment = { id: string, clientName: string | null, app: RecordContributorApp | null, destination: string | null, connectedAt: string, lastUsedAt: string | null };

export type UpdateAiConnectionPermissionsMutationVariables = Exact<{
  id: string;
  permissions: AccessPermissionsInput;
}>;


export type UpdateAiConnectionPermissionsMutation = { updateAiConnectionPermissions: { aiConnection: { id: string } } };

export type RevokeAiConnectionMutationVariables = Exact<{
  id: string;
}>;


export type RevokeAiConnectionMutation = { revokeAiConnection: string };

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
export const AiConnectionFieldsFragmentDoc = new TypedDocumentString(`
    fragment AiConnectionFields on AiConnection {
  id
  clientName
  app
  destination
  connectedAt
  lastUsedAt
}
    `, {"fragmentName":"AiConnectionFields"}) as unknown as TypedDocumentString<AiConnectionFieldsFragment, unknown>;
export const AiConnectionsPageDocument = new TypedDocumentString(`
    query AiConnectionsPage {
  viewer {
    id
    aiConnections {
      ...AiConnectionFields
    }
  }
}
    fragment AiConnectionFields on AiConnection {
  id
  clientName
  app
  destination
  connectedAt
  lastUsedAt
}`) as unknown as TypedDocumentString<AiConnectionsPageQuery, AiConnectionsPageQueryVariables>;
export const AiConnectionPageDocument = new TypedDocumentString(`
    query AiConnectionPage($id: ID!) {
  aiConnection(id: $id) {
    ...AiConnectionFields
    permissions {
      ...AccessPermissionFields
    }
  }
  ...PermissionSubjectFields
}
    fragment AiConnectionFields on AiConnection {
  id
  clientName
  app
  destination
  connectedAt
  lastUsedAt
}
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
}`) as unknown as TypedDocumentString<AiConnectionPageQuery, AiConnectionPageQueryVariables>;
export const UpdateAiConnectionPermissionsDocument = new TypedDocumentString(`
    mutation UpdateAiConnectionPermissions($id: ID!, $permissions: AccessPermissionsInput!) {
  updateAiConnectionPermissions(id: $id, permissions: $permissions) {
    aiConnection {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateAiConnectionPermissionsMutation, UpdateAiConnectionPermissionsMutationVariables>;
export const RevokeAiConnectionDocument = new TypedDocumentString(`
    mutation RevokeAiConnection($id: ID!) {
  revokeAiConnection(id: $id)
}
    `) as unknown as TypedDocumentString<RevokeAiConnectionMutation, RevokeAiConnectionMutationVariables>;
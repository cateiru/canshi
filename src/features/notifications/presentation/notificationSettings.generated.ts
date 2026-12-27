import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CleaningTargetNotificationSettingInput = {
  cleaningTargetId: string;
  enabled: boolean;
};

/** 省略した項目は変えない */
export type UpdateCatNotificationSettingsInput = {
  /** 生後半年ごとの節目に通知するか */
  birthdayHalfYearEnabled?: boolean | null | undefined;
  /** 誕生日に通知するか */
  birthdayYearlyEnabled?: boolean | null | undefined;
  /** 変更する掃除対象だけを指定する */
  cleaningTargets?: Array<CleaningTargetNotificationSettingInput> | null | undefined;
  /** 生後 100 日ごとの節目に通知するか */
  daysMilestoneEnabled?: boolean | null | undefined;
  /** 前回のシャンプーから時間がたったときに通知するか */
  shampooElapsedEnabled?: boolean | null | undefined;
  /** 前回のシャンプーから何か月たったら通知するか。1 以上 */
  shampooElapsedMonths?: number | null | undefined;
  /** 解消していない症状が続いているかを、確認するか */
  symptomOngoingEnabled?: boolean | null | undefined;
  /** 前回の体重測定から何日たったら通知するか。1 以上 */
  weightMeasurementDays?: number | null | undefined;
  /** 前回の体重測定から時間がたったときに通知するか */
  weightMeasurementEnabled?: boolean | null | undefined;
};

export type NotificationSettingsPageQueryVariables = Exact<{ [key: string]: never; }>;


export type NotificationSettingsPageQuery = { viewer: { id: string, emailNotificationSettings: { isEnabled: boolean, isSendable: boolean } | null }, cats: Array<{ id: string, name: string, memorialDate: string | null, profileImage: { id: string } | null }> };

export type CatNotificationSettingsFieldsFragment = { birthdayYearlyEnabled: boolean, birthdayHalfYearEnabled: boolean, daysMilestoneEnabled: boolean, shampooElapsedEnabled: boolean, shampooElapsedMonths: number, weightMeasurementEnabled: boolean, weightMeasurementDays: number, symptomOngoingEnabled: boolean, cleaningTargets: Array<{ enabled: boolean, cleaningTarget: { id: string, name: string } }> };

export type CatNotificationSettingsPageQueryVariables = Exact<{
  catId: string;
}>;


export type CatNotificationSettingsPageQuery = { cat: { id: string, name: string, memorialDate: string | null, notificationSettings: { birthdayYearlyEnabled: boolean, birthdayHalfYearEnabled: boolean, daysMilestoneEnabled: boolean, shampooElapsedEnabled: boolean, shampooElapsedMonths: number, weightMeasurementEnabled: boolean, weightMeasurementDays: number, symptomOngoingEnabled: boolean, cleaningTargets: Array<{ enabled: boolean, cleaningTarget: { id: string, name: string } }> } } | null };

export type UpdateCatNotificationSettingsMutationVariables = Exact<{
  catId: string;
  input: UpdateCatNotificationSettingsInput;
}>;


export type UpdateCatNotificationSettingsMutation = { updateCatNotificationSettings: { cat: { id: string } } };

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
export const CatNotificationSettingsFieldsFragmentDoc = new TypedDocumentString(`
    fragment CatNotificationSettingsFields on CatNotificationSettings {
  birthdayYearlyEnabled
  birthdayHalfYearEnabled
  daysMilestoneEnabled
  shampooElapsedEnabled
  shampooElapsedMonths
  weightMeasurementEnabled
  weightMeasurementDays
  symptomOngoingEnabled
  cleaningTargets {
    cleaningTarget {
      id
      name
    }
    enabled
  }
}
    `, {"fragmentName":"CatNotificationSettingsFields"}) as unknown as TypedDocumentString<CatNotificationSettingsFieldsFragment, unknown>;
export const NotificationSettingsPageDocument = new TypedDocumentString(`
    query NotificationSettingsPage {
  viewer {
    id
    emailNotificationSettings {
      isEnabled
      isSendable
    }
  }
  cats {
    id
    name
    memorialDate
    profileImage {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<NotificationSettingsPageQuery, NotificationSettingsPageQueryVariables>;
export const CatNotificationSettingsPageDocument = new TypedDocumentString(`
    query CatNotificationSettingsPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    memorialDate
    notificationSettings {
      ...CatNotificationSettingsFields
    }
  }
}
    fragment CatNotificationSettingsFields on CatNotificationSettings {
  birthdayYearlyEnabled
  birthdayHalfYearEnabled
  daysMilestoneEnabled
  shampooElapsedEnabled
  shampooElapsedMonths
  weightMeasurementEnabled
  weightMeasurementDays
  symptomOngoingEnabled
  cleaningTargets {
    cleaningTarget {
      id
      name
    }
    enabled
  }
}`) as unknown as TypedDocumentString<CatNotificationSettingsPageQuery, CatNotificationSettingsPageQueryVariables>;
export const UpdateCatNotificationSettingsDocument = new TypedDocumentString(`
    mutation UpdateCatNotificationSettings($catId: ID!, $input: UpdateCatNotificationSettingsInput!) {
  updateCatNotificationSettings(catId: $catId, input: $input) {
    cat {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateCatNotificationSettingsMutation, UpdateCatNotificationSettingsMutationVariables>;
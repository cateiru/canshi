import {
  type CatNotificationSettingsFormFieldErrors,
  catNotificationSettingsFormSchema,
} from "@/domain/notifications/settingsSchema";
import {
  type GraphqlFormState,
  toGraphqlFormErrors,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import type { UpdateCatNotificationSettingsInput } from "./notificationSettings.generated";

export type NotificationSettingsFormState =
  GraphqlFormState<CatNotificationSettingsFormFieldErrors>;

/** 掃除対象の通知のチェック欄の `name` */
export function cleaningEnabledFieldName(cleaningTargetId: string): string {
  return `cleaningEnabled_${cleaningTargetId}`;
}

/** 猫ごとの通知の設定を保存する。保存した後も同じ画面にとどまるため、`redirectTo` は返さない */
export async function saveNotificationSettings(
  formData: FormData,
  cleaningTargetIds: readonly string[],
  update: (input: UpdateCatNotificationSettingsInput) => Promise<unknown>,
): Promise<NotificationSettingsFormState> {
  const parsed = catNotificationSettingsFormSchema.safeParse({
    birthdayYearlyEnabled: formData.get("birthdayYearlyEnabled"),
    birthdayHalfYearEnabled: formData.get("birthdayHalfYearEnabled"),
    daysMilestoneEnabled: formData.get("daysMilestoneEnabled"),
    shampooElapsedEnabled: formData.get("shampooElapsedEnabled"),
    shampooElapsedMonths: formData.get("shampooElapsedMonths"),
    weightMeasurementEnabled: formData.get("weightMeasurementEnabled"),
    weightMeasurementDays: formData.get("weightMeasurementDays"),
    symptomOngoingEnabled: formData.get("symptomOngoingEnabled"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  try {
    await update({
      ...parsed.data,
      cleaningTargets: cleaningTargetIds.map((cleaningTargetId) => ({
        cleaningTargetId,
        enabled:
          formData.get(cleaningEnabledFieldName(cleaningTargetId)) === "on",
      })),
    });
    return {};
  } catch (error) {
    // 開いているあいだに掃除対象が削除された場合など。チェック欄ごとのエラーの表示はない
    return toGraphqlFormErrors(error, { hiddenFields: ["cleaningTargets"] });
  }
}

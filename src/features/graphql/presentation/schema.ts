import { defineAccountDeletionGraphql } from "@/features/account-deletion/presentation/graphql";
import { defineAnnouncementGraphql } from "@/features/announcements/presentation/graphql";
import { defineApiTokenGraphql } from "@/features/api/presentation/graphql";
import { defineAuthGraphql } from "@/features/auth/presentation/graphql";
import { defineBrushingRecordGraphql } from "@/features/brushing-records/presentation/graphql";
import { defineCalendarFeedGraphql } from "@/features/calendar-feeds/presentation/graphql";
import { defineCatalogFoodProductGraphql } from "@/features/catalog-food-products/presentation/graphql";
import { defineCatGraphql } from "@/features/cats/presentation/graphql";
import { defineCleaningRecordGraphql } from "@/features/cleaning/presentation/recordGraphql";
import { defineCleaningTargetGraphql } from "@/features/cleaning/presentation/targetGraphql";
import { defineEmailNotificationGraphql } from "@/features/email-notifications/presentation/graphql";
import { defineExpenseGraphql } from "@/features/expenses/presentation/graphql";
import { defineExternalAccessGraphql } from "@/features/external-access/presentation/graphql";
import { defineFeedingPresetGraphql } from "@/features/feeding-presets/presentation/graphql";
import { defineFeedingRecordGraphql } from "@/features/feeding-records/presentation/graphql";
import { defineFeedingScheduleGraphql } from "@/features/feeding-schedules/presentation/graphql";
import { defineFoodProductGraphql } from "@/features/food-products/presentation/graphql";
import { defineHospitalVisitGraphql } from "@/features/hospital-visits/presentation/graphql";
import { defineHouseholdGraphql } from "@/features/households/presentation/graphql";
import { defineInquiryGraphql } from "@/features/inquiries/presentation/graphql";
import { defineAiConnectionGraphql } from "@/features/mcp/presentation/graphql";
import { defineMediaGraphql } from "@/features/media/presentation/graphql";
import { defineMedicationDoseGraphql } from "@/features/medications/presentation/doseGraphql";
import { defineMedicationGraphql } from "@/features/medications/presentation/graphql";
import { defineMemoRecordGraphql } from "@/features/memo-records/presentation/graphql";
import { defineMemoLabelGraphql } from "@/features/memo-records/presentation/labelGraphql";
import { defineNotificationGraphql } from "@/features/notifications/presentation/graphql";
import { defineCatNotificationSettingsGraphql } from "@/features/notifications/presentation/settingsGraphql";
import { definePoopRecordGraphql } from "@/features/poop-records/presentation/graphql";
import { definePushGraphql } from "@/features/push/presentation/graphql";
import { defineRecordContributorGraphql } from "@/features/record-contributors/presentation/graphql";
import { defineRecordExportGraphql } from "@/features/record-exports/presentation/graphql";
import { defineShampooRecordGraphql } from "@/features/shampoo-records/presentation/graphql";
import { defineSymptomGraphql } from "@/features/symptoms/presentation/graphql";
import { defineTimelineGraphql } from "@/features/timeline/presentation/graphql";
import { defineUserGraphql } from "@/features/users/presentation/graphql";
import { defineVomitRecordGraphql } from "@/features/vomit-records/presentation/graphql";
import { defineWaterRecordGraphql } from "@/features/water-records/presentation/graphql";
import { defineWeightRecordGraphql } from "@/features/weight-records/presentation/graphql";
import { createGraphqlBuilder, type GraphqlBuilder } from "./builder";
import { definePaginationGraphql } from "./pagination";
import type { SchemaRestriction } from "./restriction";

/** 機能ごとの定義。機能を足したらここに並べる */
const DEFINITIONS: readonly ((builder: GraphqlBuilder) => void)[] = [
  definePaginationGraphql,
  defineUserGraphql,
  defineCatGraphql,
  defineHouseholdGraphql,
  defineRecordContributorGraphql,
  defineMediaGraphql,
  defineFoodProductGraphql,
  defineFeedingRecordGraphql,
  defineFeedingPresetGraphql,
  defineFeedingScheduleGraphql,
  defineCatalogFoodProductGraphql,
  defineWaterRecordGraphql,
  definePoopRecordGraphql,
  defineVomitRecordGraphql,
  defineWeightRecordGraphql,
  defineSymptomGraphql,
  defineMedicationGraphql,
  defineMedicationDoseGraphql,
  defineHospitalVisitGraphql,
  defineExpenseGraphql,
  defineBrushingRecordGraphql,
  defineShampooRecordGraphql,
  defineCleaningTargetGraphql,
  defineCleaningRecordGraphql,
  defineMemoLabelGraphql,
  defineMemoRecordGraphql,
  defineTimelineGraphql,
  defineNotificationGraphql,
  defineCatNotificationSettingsGraphql,
  defineAnnouncementGraphql,
  defineEmailNotificationGraphql,
  definePushGraphql,
  defineAuthGraphql,
  defineAccountDeletionGraphql,
  defineInquiryGraphql,
  defineCalendarFeedGraphql,
  defineRecordExportGraphql,
  defineExternalAccessGraphql,
  defineAiConnectionGraphql,
  defineApiTokenGraphql,
];

/**
 * 機能ごとの定義を 1 つのスキーマにまとめる。
 *
 * 1 つの builder をモジュールで共有して import の副作用で型を足すと、開発サーバーでファイルを変えたときに
 * 同じ型を 2 回足してエラーになる。そのため、作るたびに新しい builder を機能ごとの関数に渡す。
 *
 * `restriction` を渡すと、同じ定義のうち、その表に書いた型・項目だけを公開するスキーマになる
 */
export function createGraphqlSchema(restriction?: SchemaRestriction) {
  const builder = createGraphqlBuilder(restriction);
  for (const define of DEFINITIONS) {
    define(builder);
  }
  return builder.toSchema();
}

import { defineAccountDeletionGraphql } from "@/presentation/account-deletion/graphql";
import { defineAnnouncementGraphql } from "@/presentation/announcements/graphql";
import { defineApiTokenGraphql } from "@/presentation/api/graphql";
import { defineAuthGraphql } from "@/presentation/auth/graphql";
import { defineBrushingRecordGraphql } from "@/presentation/brushing-records/graphql";
import { defineCalendarFeedGraphql } from "@/presentation/calendar-feeds/graphql";
import { defineCatalogFoodProductGraphql } from "@/presentation/catalog-food-products/graphql";
import { defineCatGraphql } from "@/presentation/cats/graphql";
import { defineCleaningRecordGraphql } from "@/presentation/cleaning/recordGraphql";
import { defineCleaningTargetGraphql } from "@/presentation/cleaning/targetGraphql";
import { defineEmailNotificationGraphql } from "@/presentation/email-notifications/graphql";
import { defineExpenseGraphql } from "@/presentation/expenses/graphql";
import { defineExternalAccessGraphql } from "@/presentation/external-access/graphql";
import { defineFeedingPresetGraphql } from "@/presentation/feeding-presets/graphql";
import { defineFeedingRecordGraphql } from "@/presentation/feeding-records/graphql";
import { defineFeedingScheduleGraphql } from "@/presentation/feeding-schedules/graphql";
import { defineFoodProductGraphql } from "@/presentation/food-products/graphql";
import { defineHighlightGraphql } from "@/presentation/highlights/graphql";
import { defineHospitalVisitGraphql } from "@/presentation/hospital-visits/graphql";
import { defineHouseholdGraphql } from "@/presentation/households/graphql";
import { defineInquiryGraphql } from "@/presentation/inquiries/graphql";
import { defineAiConnectionGraphql } from "@/presentation/mcp/graphql";
import { defineMediaGraphql } from "@/presentation/media/graphql";
import { defineMedicationDoseGraphql } from "@/presentation/medications/doseGraphql";
import { defineMedicationGraphql } from "@/presentation/medications/graphql";
import { defineMemoRecordGraphql } from "@/presentation/memo-records/graphql";
import { defineMemoLabelGraphql } from "@/presentation/memo-records/labelGraphql";
import { defineNotificationGraphql } from "@/presentation/notifications/graphql";
import { defineCatNotificationSettingsGraphql } from "@/presentation/notifications/settingsGraphql";
import { definePoopRecordGraphql } from "@/presentation/poop-records/graphql";
import { definePushGraphql } from "@/presentation/push/graphql";
import { defineRecordContributorGraphql } from "@/presentation/record-contributors/graphql";
import { defineRecordExportGraphql } from "@/presentation/record-exports/graphql";
import { defineShampooRecordGraphql } from "@/presentation/shampoo-records/graphql";
import { defineSymptomGraphql } from "@/presentation/symptoms/graphql";
import { defineTimelineGraphql } from "@/presentation/timeline/graphql";
import { defineUserGraphql } from "@/presentation/users/graphql";
import { defineVomitRecordGraphql } from "@/presentation/vomit-records/graphql";
import { defineWaterRecordGraphql } from "@/presentation/water-records/graphql";
import { defineWeightRecordGraphql } from "@/presentation/weight-records/graphql";
import { createGraphqlBuilder, type GraphqlBuilder } from "./builder";
import { definePaginationGraphql } from "./pagination";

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
  defineHighlightGraphql,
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
 * 同じ型を 2 回足してエラーになる。そのため、作るたびに新しい builder を機能ごとの関数に渡す
 */
export function createGraphqlSchema() {
  const builder = createGraphqlBuilder();
  for (const define of DEFINITIONS) {
    define(builder);
  }
  return builder.toSchema();
}

import type { SchemaRestriction } from "@/features/graphql/presentation/restriction";
import { API_MEDIA_UPLOAD_PATH } from "../domain/endpoint";

/*
 * 外部接続の API で公開する型・項目。ここにないものは、画面の GraphQL にあっても公開されない。
 *
 * トークンは、発行したユーザーとして動く。家・猫を参照できるかは画面と同じリゾルバーが確かめるため、ここでは
 * 「トークンから使えてよいものか」だけを決める。項目を足したら `schema.external.graphql` の差分を見ること
 */

const QUERY_FIELDS = [
  "viewer",
  "cats",
  "cat",
  "households",
  "household",
  "feedingRecord",
  "poopRecord",
  "weightRecord",
  "vomitRecord",
  "waterRecord",
  "shampooRecord",
  "brushingRecord",
  "cleaningTarget",
  "cleaningRecord",
  "symptom",
  "medication",
  "medicationDose",
  "hospitalVisit",
  "memoRecord",
  "expense",
  "foodProduct",
  "feedingPreset",
  "catalogFoodProduct",
  "searchCatalogFoodProducts",
  // 通院と支出を紐付けるときの候補
  "linkableExpenses",
  "linkableHospitalVisits",
];

/** 追加・編集を公開する、猫の記録など */
const SAVED_ITEMS = [
  "FeedingRecord",
  "PoopRecord",
  "WeightRecord",
  "VomitRecord",
  "WaterRecord",
  "ShampooRecord",
  "BrushingRecord",
  "CleaningRecord",
  "Symptom",
  "MedicationDose",
  "HospitalVisit",
  "MemoRecord",
  "Expense",
  "Cat",
  "FoodProduct",
  "FeedingPreset",
  "FeedingSchedule",
  "MemoLabel",
];

/*
 * 次のものは公開しない（docs/context/external-access.md の「API を GraphQL にする」）。トークンが漏れたときに、
 * 取り返しのつかないことをされないようにするため
 *
 * - 記録・猫・家・商品の削除
 * - 家のメンバー・オーナー・招待
 * - アカウント・ログイン・通知・お問い合わせ・ほかの接続やトークン
 */
const MUTATION_FIELDS = [
  ...SAVED_ITEMS.flatMap((name) => [`create${name}`, `update${name}`]),
  "updateCatNotificationSettings",
  "updateHousehold",
  "deleteFeedingPreset",
  "deleteFeedingSchedule",
  "deleteMemoLabel",
];

/** 公開する型のうち、すべての項目を公開するもの */
const OPEN_TYPES = [
  "Cat",

  "FeedingRecord",
  "FeedingRecordItem",
  "FeedingTotals",
  "FeedingChartPoint",
  "PoopRecord",
  "PoopChartPoint",
  "WeightRecord",
  "WeightChartPoint",
  "VomitRecord",
  "WaterRecord",
  "ShampooRecord",
  "BrushingRecord",
  "CleaningTarget",
  "CleaningRecord",
  "CleaningCalendarDay",
  "Symptom",
  "Medication",
  "MedicationDose",
  "HospitalVisit",
  "HospitalVisitCalendarDay",
  "MemoRecord",
  "Expense",
  "ExpenseMonth",
  "ExpenseCategoryTotal",

  "TimelineEntry",
  "TimelineRecord",
  "TimelineMemorial",
  "TimelineBirthday",
  "TimelineAdoption",
  "TimelineCalendarDay",

  "RecordContributions",
  "RecordChange",
  "MediaSaveError",

  "FoodProduct",
  "FeedingPreset",
  "FeedingPresetItem",
  "FeedingSchedule",
  "MemoLabel",
  "CatNotificationSettings",
  "CleaningTargetNotificationSetting",
  "CatalogFoodProduct",
  "CatalogPackageSize",
  "CatalogFoodProductSearchResult",

  "PageInfo",
  // ページに分けた一覧
  ...[
    "FeedingRecord",
    "PoopRecord",
    "WeightRecord",
    "VomitRecord",
    "WaterRecord",
    "ShampooRecord",
    "BrushingRecord",
    "CleaningRecord",
    "Symptom",
    "MedicationDose",
    "HospitalVisit",
    "MemoRecord",
    "Expense",
    "TimelineEntry",
  ].flatMap((name) => [`${name}Connection`, `${name}Edge`]),
  // 保存の結果。飲水の記録だけは、包まずに返す
  ...[...SAVED_ITEMS, "CatNotificationSettings", "Household"]
    .filter((name) => name !== "WaterRecord")
    .map((name) => `Save${name}Payload`),
];

export const API_RESTRICTION: SchemaRestriction = {
  types: {
    Query: { fields: QUERY_FIELDS },
    Mutation: { fields: MUTATION_FIELDS },
    ...Object.fromEntries(OPEN_TYPES.map((name) => [name, {}])),

    // メールアドレスへのお知らせ・端末・トークンなどは公開しない
    Viewer: { fields: ["id", "name"] },
    // 招待・記録の出力は公開しない
    Household: {
      fields: [
        "id",
        "name",
        "viewerRole",
        "members",
        "cats",
        "foodProducts",
        "feedingPresets",
        "feedingSchedules",
        "memoLabels",
        "expenses",
        "expenseMonths",
      ],
    },
    // 画像・ファイルの本体は、CANSHI にログインしていないと読めない
    HouseholdMember: { hiddenFields: ["userId", "iconMediaAssetId"] },
    RecordContributor: { hiddenFields: ["iconMediaAssetId"] },
    MediaAsset: { hiddenFields: ["url", "thumbnailUrl"] },
  },
  // 下書きのアップロード先が、画面と違う
  describeInput: (description) =>
    description.replace("/api/media/uploads", API_MEDIA_UPLOAD_PATH),
};

import type {
  Cat,
  FeedingPreset,
  FeedingSchedule,
  FoodProduct,
} from "@/db/schema";
import { API_MEDIA_UPLOAD_PATH } from "@/features/api/domain/endpoint";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import type {
  FieldRequest,
  FieldRestriction,
  SchemaRestriction,
  TypeRestriction,
} from "@/features/graphql/presentation/restriction";
import { HOSPITAL_VISIT_MEDIA_TYPE } from "@/features/hospital-visits/domain/media";
import { MEMO_RECORD_MEDIA_TYPE } from "@/features/memo-records/domain/media";
import { getHouseholdIdsByMemoLabelIds } from "@/features/memo-records/infrastructure/labelQueries";
import { POOP_RECORD_MEDIA_TYPE } from "@/features/poop-records/domain/media";
import { SYMPTOM_MEDIA_TYPE } from "@/features/symptoms/domain/media";
import type { TimelineRecordType } from "@/features/timeline/domain/timelineEntry";
import { VOMIT_RECORD_MEDIA_TYPE } from "@/features/vomit-records/domain/media";
import {
  ALWAYS_ALLOWED_TIMELINE_TYPES,
  allowedRecordTypes,
  type CatalogOperation,
  type HouseholdOperation,
  type PermissionRecordType,
} from "../../domain/permissionRules";
import {
  accessOf,
  canOperateHousehold,
  canReadRecord,
  isCatVisible,
  isHouseholdVisible,
  RECORD_LABEL,
  requireCatalogOperation,
  requireHouseholdOperation,
  requireReadableRecord,
} from "./access";
import {
  createsExpense,
  createsInHousehold,
  createsRecord,
  isExpenseVisible,
  operatesCat,
  operatesHousehold,
  savesMemo,
  updatesExpense,
  updatesRecord,
  usesHouseholdItem,
} from "./mutationRules";

/*
 * 外部接続の API（`/api/v2/graphql`）で公開する型・項目と、それぞれを読む・書く前に確かめること。
 *
 * - ここにない型・項目は、画面の GraphQL にあっても公開されない。項目を足したら、`schema.external.graphql` の
 *   差分を見て、トークンに許可した範囲で守られているかを確かめる
 * - 確認は 2 段ある。項目の `check` は、何を読む・書くかを先に確かめ、許可していないものを断る。型の `isVisible` は、
 *   どこからたどってきた値でも、返す前に 1 つずつ確かめる（記録に紐付いた別の記録、支出に関連する猫など）
 */

/** そのまま公開してよいもの。確かめるものは、これを持つ型・項目の側で確かめている */
const OPEN = {};

type CatScoped = { catId: string };

/** 猫の記録の型。その猫の、その種類の読み取りを許可しているときだけ見せる */
function recordType(type: PermissionRecordType, label = RECORD_LABEL[type]) {
  return {
    label,
    isVisible: ({ catId }: CatScoped, ctx: GraphqlContext) =>
      canReadRecord(ctx, catId, type),
  } satisfies TypeRestriction;
}

/** 猫の項目のうち、記録の読み取りが要るもの（一覧・グラフ・集計） */
function readsOwnRecords(type: PermissionRecordType): FieldRestriction {
  return {
    check: ({ parent, ctx }: FieldRequest<Cat>) => {
      requireReadableRecord(ctx, parent.id, type);
      return undefined;
    },
  };
}

/** 猫の ID を引数で受け取る、記録の 1 件の読み取り */
function readsRecord(type: PermissionRecordType): FieldRestriction {
  return {
    check: ({ args, ctx }: FieldRequest<unknown, CatScoped>) => {
      requireReadableRecord(ctx, args.catId, type);
      return undefined;
    },
  };
}

/** 家の項目のうち、家ごとの操作の許可が要るもの */
function readsHousehold(operation: HouseholdOperation): FieldRestriction {
  return {
    check: ({ parent, ctx }: FieldRequest<{ id: string }>) => {
      requireHouseholdOperation(ctx, parent.id, operation);
      return undefined;
    },
  };
}

/** 家に属するものの型 */
function householdItemType<Item extends { householdId: string | null }>(
  label: string,
  operation: HouseholdOperation,
) {
  return {
    label,
    isVisible: ({ id, householdId }: Item & { id: string }, ctx) =>
      accessOf(ctx).grantedIds.has(id) ||
      canOperateHousehold(ctx, householdId, operation),
  } satisfies TypeRestriction;
}

function usesCatalog(operation: CatalogOperation): FieldRestriction {
  return {
    check: ({ ctx }: FieldRequest) => {
      requireCatalogOperation(ctx, operation);
      return undefined;
    },
  };
}

/** タイムラインは、許可した種類の記録と記念日だけにする。件数・カレンダーにも出さないよう、読む前に絞る */
const readsTimeline: FieldRestriction = {
  check: ({
    parent,
    args,
    ctx,
  }: FieldRequest<Cat, { types?: readonly TimelineRecordType[] | null }>) => {
    const allowed: TimelineRecordType[] = [
      ...ALWAYS_ALLOWED_TIMELINE_TYPES,
      ...allowedRecordTypes(accessOf(ctx).permissions, parent.id),
    ];
    return {
      ...args,
      types: args.types?.filter((type) => allowed.includes(type)) ?? allowed,
    };
  },
};

/** ページに分けた一覧の型（`<名前>Connection`・`<名前>Edge`） */
function connectionTypes(names: readonly string[]) {
  return Object.fromEntries(
    names.flatMap((name) => [
      [`${name}Connection`, OPEN],
      [`${name}Edge`, OPEN],
    ]),
  );
}

/** 保存の結果の型。中身は、返す型の側で確かめる */
function savePayloadTypes(names: readonly string[]) {
  return Object.fromEntries(names.map((name) => [`Save${name}Payload`, OPEN]));
}

/** 編集だけを許可して、読み取りを許可していないことがあるものの、保存の結果の型 */
function maskedPayload(field: string, others: readonly string[] = []) {
  return {
    fields: {
      [field]: { nullable: true },
      ...Object.fromEntries(others.map((name) => [name, OPEN])),
    },
  } satisfies TypeRestriction;
}

/** 記録の型と、その種類。`record` は、追加・編集の項目の名前に使う */
const QUERY_FIELDS = {
  viewer: OPEN,
  cats: OPEN,
  cat: OPEN,
  households: OPEN,
  household: OPEN,
  feedingRecord: readsRecord("feeding"),
  poopRecord: readsRecord("poop"),
  weightRecord: readsRecord("weight"),
  vomitRecord: readsRecord("vomit"),
  waterRecord: readsRecord("water"),
  shampooRecord: readsRecord("shampoo"),
  brushingRecord: readsRecord("brushing"),
  cleaningTarget: readsRecord("cleaning"),
  cleaningRecord: readsRecord("cleaning"),
  symptom: readsRecord("symptom"),
  medication: readsRecord("medicationDose"),
  medicationDose: readsRecord("medicationDose"),
  hospitalVisit: readsRecord("hospitalVisit"),
  memoRecord: readsRecord("memo"),
  expense: OPEN,
  foodProduct: usesHouseholdItem("foodProduct", "read"),
  feedingPreset: usesHouseholdItem("feedingPreset", "read"),
  catalogFoodProduct: usesCatalog("catalogFoodProduct:read"),
  searchCatalogFoodProducts: usesCatalog("catalogFoodProduct:read"),
} satisfies Record<string, FieldRestriction>;

/*
 * 記録・猫・家・商品の削除、保管庫、服薬予定・掃除対象の登録、メモリー、アカウント・通知・接続の設定などは
 * 公開しない（docs/context/external-access.md の「操作の範囲」）
 */
const MUTATION_FIELDS = {
  createFeedingRecord: createsRecord("feeding"),
  updateFeedingRecord: updatesRecord("feeding"),
  createPoopRecord: createsRecord("poop"),
  updatePoopRecord: updatesRecord("poop", POOP_RECORD_MEDIA_TYPE),
  createWeightRecord: createsRecord("weight"),
  updateWeightRecord: updatesRecord("weight"),
  createVomitRecord: createsRecord("vomit"),
  updateVomitRecord: updatesRecord("vomit", VOMIT_RECORD_MEDIA_TYPE),
  createWaterRecord: createsRecord("water"),
  updateWaterRecord: updatesRecord("water"),
  createShampooRecord: createsRecord("shampoo"),
  updateShampooRecord: updatesRecord("shampoo"),
  createBrushingRecord: createsRecord("brushing"),
  updateBrushingRecord: updatesRecord("brushing"),
  createCleaningRecord: createsRecord("cleaning"),
  updateCleaningRecord: updatesRecord("cleaning"),
  createSymptom: createsRecord("symptom"),
  updateSymptom: updatesRecord("symptom", SYMPTOM_MEDIA_TYPE),
  createMedicationDose: createsRecord("medicationDose"),
  updateMedicationDose: updatesRecord("medicationDose"),
  createHospitalVisit: createsRecord("hospitalVisit"),
  updateHospitalVisit: updatesRecord(
    "hospitalVisit",
    HOSPITAL_VISIT_MEDIA_TYPE,
  ),
  createMemoRecord: savesMemo(createsRecord("memo")),
  updateMemoRecord: savesMemo(updatesRecord("memo", MEMO_RECORD_MEDIA_TYPE)),
  createExpense: createsExpense,
  updateExpense: updatesExpense,

  createCat: createsInHousehold("cat:create"),
  updateCat: operatesCat("id", "cat:update"),
  updateCatNotificationSettings: operatesCat("catId", "catNotification:update"),

  createFoodProduct: createsInHousehold("foodProduct:create"),
  updateFoodProduct: usesHouseholdItem("foodProduct", "update"),
  createFeedingPreset: createsInHousehold("feedingPreset:create"),
  updateFeedingPreset: usesHouseholdItem("feedingPreset", "update"),
  deleteFeedingPreset: usesHouseholdItem("feedingPreset", "delete"),
  createFeedingSchedule: createsInHousehold("feedingSchedule:create"),
  updateFeedingSchedule: usesHouseholdItem("feedingSchedule", "update"),
  deleteFeedingSchedule: usesHouseholdItem("feedingSchedule", "delete"),
  createMemoLabel: createsInHousehold("memoLabel:create"),
  updateMemoLabel: usesHouseholdItem("memoLabel", "update"),
  deleteMemoLabel: usesHouseholdItem("memoLabel", "delete"),

  updateHousehold: operatesHousehold("id", "household:update"),
  removeHouseholdMember: operatesHousehold(
    "householdId",
    "householdMember:update",
  ),
  transferHouseholdOwnership: operatesHousehold(
    "householdId",
    "householdMember:update",
  ),
  createHouseholdInvitation: operatesHousehold(
    "householdId",
    "householdInvitation:create",
  ),
  revokeHouseholdInvitation: operatesHousehold(
    "householdId",
    "householdInvitation:delete",
  ),
} satisfies Record<string, FieldRestriction>;

const CAT_FIELDS = {
  ...Object.fromEntries(
    [
      "id",
      "name",
      "household",
      "sex",
      "birthDate",
      "birthDatePrecision",
      "breed",
      "adoptedAt",
      "neuterStatus",
      "coatColor",
      "memorialDate",
      "profileImage",
    ].map((name) => [name, OPEN]),
  ),
  timeline: readsTimeline,
  timelineCalendar: readsTimeline,
  feedingRecords: readsOwnRecords("feeding"),
  feedingChart: readsOwnRecords("feeding"),
  recentFoodProducts: readsOwnRecords("feeding"),
  poopRecords: readsOwnRecords("poop"),
  poopChart: readsOwnRecords("poop"),
  weightRecords: readsOwnRecords("weight"),
  weightChart: readsOwnRecords("weight"),
  vomitRecords: readsOwnRecords("vomit"),
  waterRecords: readsOwnRecords("water"),
  shampooRecords: readsOwnRecords("shampoo"),
  brushingRecords: readsOwnRecords("brushing"),
  cleaningTargets: readsOwnRecords("cleaning"),
  symptoms: readsOwnRecords("symptom"),
  medications: readsOwnRecords("medicationDose"),
  hospitalVisits: readsOwnRecords("hospitalVisit"),
  hospitalVisitCalendar: readsOwnRecords("hospitalVisit"),
  expenses: readsOwnRecords("expense"),
  expenseMonths: readsOwnRecords("expense"),
  memoRecords: readsOwnRecords("memo"),
  usedMemoLabels: readsOwnRecords("memo"),
  notificationSettings: {
    check: ({ parent, ctx }: FieldRequest<Cat>) => {
      requireHouseholdOperation(
        ctx,
        parent.householdId as string,
        "catNotification:read",
      );
      return undefined;
    },
  },
} satisfies Record<string, FieldRestriction>;

const labelHouseholdLoader = graphqlLoader<string>((labelIds, _args, { env }) =>
  getHouseholdIdsByMemoLabelIds(labelIds, env.DB),
);

/** ラベルは家の ID を持たずに返るため、家を読んでから、読み取りを許可しているかを確かめる */
async function canReadLabel(
  { id }: { id: string },
  ctx: GraphqlContext,
): Promise<boolean> {
  return (
    accessOf(ctx).grantedIds.has(id) ||
    canOperateHousehold(
      ctx,
      (await labelHouseholdLoader(ctx, null).load(id)) ?? null,
      "memoLabel:read",
    )
  );
}

export const EXTERNAL_RESTRICTION: SchemaRestriction = {
  types: {
    Query: { fields: QUERY_FIELDS },
    Mutation: { fields: MUTATION_FIELDS },

    // 名前のほか（メールアドレスへのお知らせ・端末・トークンなど）は公開しない
    Viewer: { fields: { id: OPEN, name: OPEN } },
    Cat: {
      label: "ねこ",
      isVisible: ({ id }: Cat, ctx) => isCatVisible(ctx, id),
      fields: CAT_FIELDS,
    },
    Household: {
      label: "家",
      isVisible: ({ id }: { id: string }, ctx) => isHouseholdVisible(ctx, id),
      // 家の支出（expenses・expenseMonths）は、読み取りを許可していない猫の分も含むため公開しない
      fields: {
        id: OPEN,
        name: OPEN,
        viewerRole: OPEN,
        cats: OPEN,
        members: readsHousehold("householdMember:read"),
        invitations: readsHousehold("householdInvitation:read"),
        foodProducts: readsHousehold("foodProduct:read"),
        feedingPresets: readsHousehold("feedingPreset:read"),
        feedingSchedules: readsHousehold("feedingSchedule:read"),
        memoLabels: readsHousehold("memoLabel:read"),
      },
    },
    // 画像は、CANSHI にログインしていないと読めない
    HouseholdMember: { hiddenFields: ["iconMediaAssetId"] },
    HouseholdInvitation: OPEN,

    FeedingRecord: recordType("feeding"),
    FeedingRecordItem: OPEN,
    FeedingTotals: OPEN,
    FeedingChartPoint: OPEN,
    PoopRecord: recordType("poop"),
    PoopChartPoint: OPEN,
    WeightRecord: recordType("weight"),
    WeightChartPoint: OPEN,
    VomitRecord: recordType("vomit"),
    WaterRecord: recordType("water"),
    ShampooRecord: recordType("shampoo"),
    BrushingRecord: recordType("brushing"),
    CleaningTarget: recordType("cleaning", "掃除対象"),
    CleaningRecord: recordType("cleaning"),
    CleaningCalendarDay: OPEN,
    Symptom: recordType("symptom"),
    Medication: recordType("medicationDose", "服薬予定"),
    MedicationDose: recordType("medicationDose"),
    HospitalVisit: recordType("hospitalVisit"),
    HospitalVisitCalendarDay: OPEN,
    MemoRecord: recordType("memo"),
    Expense: { label: RECORD_LABEL.expense, isVisible: isExpenseVisible },
    ExpenseMonth: OPEN,
    ExpenseCategoryTotal: OPEN,

    TimelineEntry: OPEN,
    TimelineRecord: OPEN,
    TimelineMemorial: OPEN,
    TimelineBirthday: OPEN,
    TimelineAdoption: OPEN,
    TimelineCalendarDay: OPEN,

    // ユーザー・接続・トークンの ID は返さない
    RecordContributions: OPEN,
    RecordContributor: { hiddenFields: ["iconMediaAssetId"] },
    RecordChange: OPEN,
    // ファイルの本体は、CANSHI にログインしていないと読めない
    MediaAsset: { hiddenFields: ["url", "thumbnailUrl"] },
    MediaSaveError: OPEN,

    FoodProduct: householdItemType<FoodProduct>("商品", "foodProduct:read"),
    FeedingPreset: householdItemType<FeedingPreset>(
      "プリセット",
      "feedingPreset:read",
    ),
    FeedingPresetItem: OPEN,
    FeedingSchedule: householdItemType<FeedingSchedule>(
      "ごはんの時間",
      "feedingSchedule:read",
    ),
    // メモに付いているラベルの名前は、メモの中身として読める。数は家のすべての猫の分なので、ラベルを読めるときだけ返す
    MemoLabel: {
      fields: {
        id: OPEN,
        name: OPEN,
        memoCount: {
          nullable: true,
          transform: async (
            count: number,
            { parent, ctx }: FieldRequest<{ id: string }>,
          ) => ((await canReadLabel(parent, ctx)) ? count : null),
        },
      },
    },
    CatNotificationSettings: OPEN,
    CleaningTargetNotificationSetting: {
      isVisible: ({ target }: { target: CatScoped }, ctx) =>
        canReadRecord(ctx, target.catId, "cleaning"),
    },

    CatalogFoodProduct: OPEN,
    CatalogPackageSize: OPEN,
    CatalogFoodProductSearchResult: OPEN,

    PageInfo: OPEN,
    ...connectionTypes([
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
    ]),
    ...savePayloadTypes([
      "FeedingRecord",
      "PoopRecord",
      "WeightRecord",
      "VomitRecord",
      "ShampooRecord",
      "BrushingRecord",
      "CleaningRecord",
      "Symptom",
      "MedicationDose",
      "HospitalVisit",
      "MemoRecord",
      "Expense",
      "Cat",
      "CatNotificationSettings",
      "Household",
    ]),
    SaveFoodProductPayload: maskedPayload("foodProduct", ["mediaError"]),
    SaveFeedingPresetPayload: maskedPayload("feedingPreset"),
    SaveFeedingSchedulePayload: maskedPayload("feedingSchedule"),
    SaveMemoLabelPayload: {
      fields: {
        memoLabel: {
          nullable: true,
          transform: async (label: { id: string }, { ctx }: FieldRequest) =>
            (await canReadLabel(label, ctx)) ? label : null,
        },
      },
    },
    CreateHouseholdInvitationPayload: OPEN,
  },
  hiddenInputFields: {
    // 通院は病院代を、支出は通院との紐付けを扱わない（それぞれ別の記録の種類の許可が要るため）
    CreateHospitalVisitInput: ["expenseAmountYen", "linkExpenseRecordId"],
    UpdateHospitalVisitInput: ["expenseAmountYen"],
    CreateExpenseInput: ["hospitalVisitIds"],
    UpdateExpenseInput: ["hospitalVisitIds"],
    // 猫のプロフィールの画像は、トークンに許可できる操作にない
    UpdateCatInput: ["profileImageId"],
  },
  // 下書きのアップロード先が画面と違う。もう付いている写真・動画を外す編集は断る（`./mutationRules.ts`）
  describeInput: (description) =>
    description
      .replace("/api/media/uploads", API_MEDIA_UPLOAD_PATH)
      .replace(
        "省略すると変えず、含めなかったもの（null なら全部）は削除する",
        "省略すると変えない。もう付いているものを外すことはできない",
      ),
};

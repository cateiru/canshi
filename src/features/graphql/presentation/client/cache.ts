import type {
  Cache,
  CacheExchangeOpts,
  FieldInfo,
  UpdateResolver,
} from "@urql/exchange-graphcache";

/*
 * GraphQL で読んだデータのキャッシュ（Graphcache）の設定。データは型と `id` ごとに 1 つにまとまり、
 * 書き込みの応答で返した項目は、同じデータを表示しているほかの画面にも反映される。
 *
 * 記録の追加・削除・並び順は応答からはわからないため、どの一覧を読み直すかを `updates` に書く。
 * 書き忘れは `cache.test.ts` で見つかる。画面は開くたびにサーバーから読み直すため、ほかの画面の表示が
 * 一瞬古いだけで困らないもの（商品の使われ方など）までは書かなくてよい
 */

/** `id` を持たない型。まとめる先がないため、読んだ場所（親の項目）ごとに持つ */
const embedded = () => null;

/** いくつかの一覧をまとめて直す */
function updateAll<Args>(
  ...updates: UpdateResolver<unknown, Args>[]
): UpdateResolver<unknown, Args> {
  return (...params) => {
    for (const update of updates) {
      update(...params);
    }
  };
}

/** 型の上から直接読む一覧（`cats` など）を読み直させる */
function refreshQuery(fieldName: string): UpdateResolver<unknown, unknown> {
  return (_result, _args, cache) => {
    for (const field of cache.inspectFields("Query")) {
      if (field.fieldName === fieldName) {
        cache.invalidate("Query", fieldName, field.arguments ?? undefined);
      }
    }
  };
}

/**
 * 読んだものをすべて読み直させる。所属する家が変わり、参照できる猫・記録がまとめて変わるときに使う
 */
const refreshAll: UpdateResolver = (_result, _args, cache) => {
  for (const field of cache.inspectFields("Query")) {
    cache.invalidate("Query", field.fieldName, field.arguments ?? undefined);
  }
};

/** 書き込みの引数の `householdId` の家を読み直させる。メンバー・権限・招待が変わるときに使う */
const refreshHousehold: UpdateResolver<unknown, { householdId: string }> = (
  _result,
  { householdId },
  cache,
) => {
  cache.invalidate({ __typename: "Household", id: householdId });
};

/**
 * 家の一覧（`fieldName`。ごはん商品など）を、引数の違うものも含めて読み直させる。
 * どの家かは、書き込みの引数の `input.householdId` で決まる
 */
function refreshHouseholdList(
  fieldName: string,
): UpdateResolver<unknown, { input: { householdId: string } }> {
  return (_result, { input }, cache) => {
    const household = { __typename: "Household", id: input.householdId };
    for (const field of cache.inspectFields(household)) {
      if (field.fieldName === fieldName) {
        cache.invalidate(household, fieldName, field.arguments ?? undefined);
      }
    }
  };
}

/** 読んだことのある `typename` をすべて読み直させる。書き込みの引数から、どれが変わるかわからないときに使う */
function refreshType(typename: string): UpdateResolver {
  return (_result, _args, cache) => {
    cache.invalidate(typename);
  };
}

/** 猫の一覧のうち、読んだことのあるもの（引数の違うページごとに 1 つ） */
function readCatFields(
  cache: Cache,
  catId: string,
  fieldName: string,
): FieldInfo[] {
  return cache
    .inspectFields({ __typename: "Cat", id: catId })
    .filter((field) => field.fieldName === fieldName);
}

/**
 * 追加・編集の後に、猫の一覧（`fieldName`）をどのページも読み直させる。編集でも、日時を変えると並び順が変わる。
 * どの猫かは、書き込みの引数の `catId` で決まる
 */
function refreshCatList(
  fieldName: string,
): UpdateResolver<unknown, { catId: string }> {
  return (_result, { catId }, cache) => {
    for (const field of readCatFields(cache, catId, fieldName)) {
      cache.invalidate(
        { __typename: "Cat", id: catId },
        field.fieldName,
        field.arguments ?? undefined,
      );
    }
  };
}

/**
 * 削除した記録を、猫の一覧（`fieldName`）のどのページからも外す。表示中の一覧からもすぐに消える。
 * 件数や次のページの有無は、`useGraphqlDelete` が読み直して合わせる
 */
function removeFromCatList(
  fieldName: string,
  typename: string,
): UpdateResolver<unknown, { catId: string; id: string }> {
  const removeRecord = removeEntity(typename);
  return (result, args, cache, info) => {
    const { catId, id } = args;
    const deletedKey = cache.keyOfEntity({ __typename: typename, id });
    for (const field of readCatFields(cache, catId, fieldName)) {
      const connection = cache.resolve(
        { __typename: "Cat", id: catId },
        field.fieldKey,
      ) as string | null;
      const edges = cache.resolve(connection, "edges") as string[] | null;
      if (connection && edges) {
        cache.link(
          connection,
          "edges",
          edges.filter((edge) => cache.resolve(edge, "node") !== deletedKey),
        );
      }
    }
    // 一覧から外した後に消す。1 件だけを読んでいた画面も読み直す
    removeRecord(result, args, cache, info);
  };
}

/** 削除したもの（`typename`）を消す。それを読んでいた画面は、どこから参照していても読み直す */
function removeEntity(
  typename: string,
): UpdateResolver<unknown, { id: string }> {
  return (_result, { id }, cache) => {
    cache.invalidate({ __typename: typename, id });
  };
}

/** ごはんの記録の追加・編集で変わる、猫の一覧・グラフ */
const refreshFeedingRecords = updateAll(
  refreshCatList("feedingRecords"),
  refreshCatList("feedingChart"),
  refreshCatList("recentFoodProducts"),
);

/**
 * 支出の一覧・合計・紐付けの候補を読み直させる。支出は家に属し、関連するどの猫の一覧にも出る。書き込みの引数からは
 * 変わる家・猫がわからないため、読んだことのある家・猫をすべて対象にする
 */
const refreshExpenses: UpdateResolver = (_result, _args, cache) => {
  // `cat { household { expenses } }` のように入れ子で読んだ家・猫もたどる（回している間に足したものも対象になる）
  const parents = new Set(["Query"]);
  for (const parent of parents) {
    for (const { fieldName, fieldKey } of cache.inspectFields(parent)) {
      if (["cat", "cats", "household", "households"].includes(fieldName)) {
        const read = cache.resolve(parent, fieldKey) as
          | string
          | string[]
          | null;
        for (const key of [read ?? []].flat()) {
          parents.add(key);
        }
      } else if (EXPENSE_FIELDS.includes(fieldName)) {
        cache.invalidate(parent, fieldKey);
      }
    }
  }
};

/** 支出を書き込むと変わる、家・猫・`Query` の項目 */
const EXPENSE_FIELDS = [
  "expenses",
  "expenseMonths",
  "linkableHospitalVisits",
  "linkableExpenses",
];

/** 支出の追加・編集。通院の記録から読む病院代も変わる */
const refreshExpensesAndVisits = updateAll(
  refreshExpenses,
  refreshType("HospitalVisit"),
);

/** 通院の記録の書き込みで変わる、カレンダーと病院代の支出 */
const refreshVisitSummaries = updateAll<{ catId: string }>(
  refreshCatList("hospitalVisitCalendar"),
  refreshExpenses,
  refreshType("Expense"),
);

/**
 * メモの書き込みで変わる、ラベルの付いている数と、ラベルの一覧。メモを保存すると、家のラベルが増えることもある。
 * 書き込みの引数からは、変わる家・ラベルがわからない
 */
const refreshMemoLabels = updateAll<{ catId: string }>(
  refreshCatList("usedMemoLabels"),
  refreshType("Household"),
  refreshType("MemoLabel"),
);

/** 服薬予定の編集。服薬予定・服薬歴のどちらの一覧に入るかと、終わったかどうか（`isEnded` など）も変わる */
const refreshMedications = updateAll<{ catId: string }>(
  refreshCatList("medications"),
  refreshType("Medication"),
);

export const cacheOptions = {
  // 一覧の Connection・Edge・PageInfo は、書かなくても `id` のない型として扱われる
  keys: {
    CatalogFoodProductSearchResult: embedded,
    CatalogPackageSize: embedded,
    CleaningCalendarDay: embedded,
    CleaningTargetPreset: embedded,
    CreateHouseholdInvitationPayload: embedded,
    ExpenseCategoryTotal: embedded,
    ExpenseMonth: embedded,
    FeedingChartPoint: embedded,
    FeedingPresetItem: embedded,
    FeedingTotals: embedded,
    HospitalVisitCalendarDay: embedded,
    HouseholdInvitationPreview: embedded,
    HouseholdMember: embedded,
    MediaSaveError: embedded,
    PoopChartPoint: embedded,
    RecordChange: embedded,
    RecordContributions: embedded,
    RecordContributor: embedded,
    SaveBrushingRecordPayload: embedded,
    SaveCatPayload: embedded,
    SaveCleaningRecordPayload: embedded,
    SaveCleaningTargetPayload: embedded,
    SaveExpensePayload: embedded,
    SaveFeedingPresetPayload: embedded,
    SaveFeedingRecordPayload: embedded,
    SaveFeedingSchedulePayload: embedded,
    SaveFoodProductPayload: embedded,
    SaveHospitalVisitPayload: embedded,
    SaveHouseholdPayload: embedded,
    SaveMedicationDosePayload: embedded,
    SaveMedicationPayload: embedded,
    SaveMemoLabelPayload: embedded,
    SaveMemoRecordPayload: embedded,
    SavePoopRecordPayload: embedded,
    SaveShampooRecordPayload: embedded,
    SaveSymptomPayload: embedded,
    SaveVomitRecordPayload: embedded,
    SaveWeightRecordPayload: embedded,
    WeightChartPoint: embedded,
  },
  updates: {
    // 書き込みを足したら、応答だけでは直らない一覧をここに書く。なければ `() => {}` にする
    Mutation: {
      createCat: updateAll(refreshQuery("cats"), refreshHouseholdList("cats")),
      updateCat: () => {},
      markCatNeutered: () => {},
      memorializeCat: () => {},
      restoreCatFromMemorial: () => {},
      deleteCat: removeEntity("Cat"),

      createHousehold: refreshQuery("households"),
      updateHousehold: () => {},
      deleteHousehold: refreshAll,
      removeHouseholdMember: refreshHousehold,
      transferHouseholdOwnership: refreshHousehold,
      leaveHousehold: refreshAll,
      acceptHouseholdInvitation: refreshAll,
      createHouseholdInvitation: refreshHousehold,
      revokeHouseholdInvitation: refreshHousehold,

      createFoodProduct: refreshHouseholdList("foodProducts"),
      updateFoodProduct: () => {},
      deleteFoodProduct: removeEntity("FoodProduct"),
      archiveFoodProduct: refreshType("Household"),
      restoreFoodProduct: refreshType("Household"),
      addCatalogFoodProduct: updateAll<{
        id: string;
        input: { householdId: string };
      }>(refreshHouseholdList("foodProducts"), (_result, { id }, cache) => {
        cache.invalidate(
          { __typename: "CatalogFoodProduct", id },
          "addedFoodProducts",
        );
      }),

      deleteMediaAsset: removeEntity("MediaAsset"),
      discardPendingMedia: () => {},

      createBrushingRecord: refreshCatList("brushingRecords"),
      updateBrushingRecord: refreshCatList("brushingRecords"),
      deleteBrushingRecord: removeFromCatList(
        "brushingRecords",
        "BrushingRecord",
      ),

      createCleaningTarget: refreshCatList("cleaningTargets"),
      // 頻度を変えると、次回の予定日も変わる
      updateCleaningTarget: refreshType("CleaningTarget"),
      // 掃除対象の記録も一緒に消える
      deleteCleaningTarget: updateAll(
        removeEntity("CleaningTarget"),
        refreshType("CleaningRecord"),
      ),

      // 記録は掃除対象に属し、前回の実施日・次回の予定日も変わる
      createCleaningRecord: refreshType("CleaningTarget"),
      createCleaningRecordNow: refreshType("CleaningTarget"),
      updateCleaningRecord: refreshType("CleaningTarget"),
      deleteCleaningRecord: updateAll(
        removeEntity("CleaningRecord"),
        refreshType("CleaningTarget"),
      ),

      createExpense: refreshExpensesAndVisits,
      updateExpense: refreshExpensesAndVisits,
      deleteExpense: updateAll(removeEntity("Expense"), refreshExpenses),

      createFeedingRecord: refreshFeedingRecords,
      updateFeedingRecord: refreshFeedingRecords,
      deleteFeedingRecord: updateAll(
        removeFromCatList("feedingRecords", "FeedingRecord"),
        refreshCatList("feedingChart"),
        refreshCatList("recentFoodProducts"),
      ),

      createFeedingPreset: refreshHouseholdList("feedingPresets"),
      updateFeedingPreset: () => {},
      deleteFeedingPreset: removeEntity("FeedingPreset"),

      createFeedingSchedule: refreshHouseholdList("feedingSchedules"),
      updateFeedingSchedule: () => {},
      deleteFeedingSchedule: removeEntity("FeedingSchedule"),

      createHospitalVisit: updateAll(
        refreshCatList("hospitalVisits"),
        refreshVisitSummaries,
      ),
      updateHospitalVisit: updateAll(
        refreshCatList("hospitalVisits"),
        refreshVisitSummaries,
      ),
      deleteHospitalVisit: updateAll(
        removeFromCatList("hospitalVisits", "HospitalVisit"),
        refreshVisitSummaries,
      ),

      createMemoLabel: refreshHouseholdList("memoLabels"),
      updateMemoLabel: () => {},
      deleteMemoLabel: removeEntity("MemoLabel"),

      createMemoRecord: updateAll(
        refreshCatList("memoRecords"),
        refreshMemoLabels,
      ),
      updateMemoRecord: updateAll(
        refreshCatList("memoRecords"),
        refreshMemoLabels,
      ),
      deleteMemoRecord: updateAll(
        removeFromCatList("memoRecords", "MemoRecord"),
        refreshMemoLabels,
      ),

      createMedication: refreshCatList("medications"),
      updateMedication: refreshMedications,
      deleteMedication: removeEntity("Medication"),
      archiveMedication: refreshMedications,
      restoreMedication: refreshMedications,

      createMedicationDose: refreshType("Medication"),
      updateMedicationDose: refreshType("Medication"),
      deleteMedicationDose: updateAll(
        removeEntity("MedicationDose"),
        refreshType("Medication"),
      ),

      createPoopRecord: updateAll(
        refreshCatList("poopRecords"),
        refreshCatList("poopChart"),
      ),
      updatePoopRecord: updateAll(
        refreshCatList("poopRecords"),
        refreshCatList("poopChart"),
      ),
      deletePoopRecord: updateAll(
        removeFromCatList("poopRecords", "PoopRecord"),
        refreshCatList("poopChart"),
      ),

      createShampooRecord: refreshCatList("shampooRecords"),
      updateShampooRecord: refreshCatList("shampooRecords"),
      deleteShampooRecord: removeFromCatList("shampooRecords", "ShampooRecord"),

      createSymptom: refreshCatList("symptoms"),
      updateSymptom: refreshCatList("symptoms"),
      deleteSymptom: removeFromCatList("symptoms", "Symptom"),

      createVomitRecord: refreshCatList("vomitRecords"),
      updateVomitRecord: refreshCatList("vomitRecords"),
      deleteVomitRecord: removeFromCatList("vomitRecords", "VomitRecord"),

      createWaterRecord: refreshCatList("waterRecords"),
      updateWaterRecord: refreshCatList("waterRecords"),
      deleteWaterRecord: removeFromCatList("waterRecords", "WaterRecord"),

      createWeightRecord: updateAll(
        refreshCatList("weightRecords"),
        refreshCatList("weightChart"),
      ),
      updateWeightRecord: updateAll(
        refreshCatList("weightRecords"),
        refreshCatList("weightChart"),
      ),
      deleteWeightRecord: updateAll(
        removeFromCatList("weightRecords", "WeightRecord"),
        refreshCatList("weightChart"),
      ),
    },
  },
} satisfies Partial<CacheExchangeOpts>;

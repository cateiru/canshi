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
  // `cat(id)` は、読んだことのある猫から直接読むため（`resolvers`）、猫も読み直させる
  cache.invalidate("Cat");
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

/** 猫の項目（`fieldName`）を、引数の違うものも含めて読み直させる */
function refreshCatField(cache: Cache, catId: string, fieldName: string) {
  for (const field of readCatFields(cache, catId, fieldName)) {
    cache.invalidate(
      { __typename: "Cat", id: catId },
      field.fieldName,
      field.arguments ?? undefined,
    );
  }
}

/**
 * 追加・編集の後に、猫の一覧（`fieldName`）をどのページも読み直させる。編集でも、日時を変えると並び順が変わる。
 * どの猫かは、書き込みの引数の `catId` で決まる
 */
function refreshCatList(
  fieldName: string,
): UpdateResolver<unknown, { catId: string }> {
  return (_result, { catId }, cache) => {
    refreshCatField(cache, catId, fieldName);
  };
}

/** どの記録の書き込みでも変わる、猫のタイムラインとそのカレンダー・ハイライト */
const CAT_SUMMARY_FIELDS = ["timeline", "timelineCalendar", "highlights"];

const refreshCatSummaries = updateAll(
  ...CAT_SUMMARY_FIELDS.map((fieldName) => refreshCatList(fieldName)),
);

/** 記録の追加・編集の後に、猫の記録の一覧（`fieldName`）と、タイムライン・ハイライトを読み直させる */
function refreshRecords(fieldName: string) {
  return updateAll(refreshCatList(fieldName), refreshCatSummaries);
}

/**
 * 猫のプロフィールの編集。生年月日・お迎え日・メモリーへ移した日を変えると、タイムラインの記念日と
 * ハイライトも変わる
 */
const refreshEditedCat: UpdateResolver<unknown, { id: string }> = (
  _result,
  { id },
  cache,
) => {
  for (const fieldName of CAT_SUMMARY_FIELDS) {
    refreshCatField(cache, id, fieldName);
  }
};

/**
 * 削除した記録を、猫の一覧（`fieldName`）のどのページからも外す。表示中の一覧からもすぐに消える。
 * 件数や次のページの有無は、`useGraphqlDelete` が読み直して合わせる。タイムライン・ハイライトは読み直させる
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
    refreshCatSummaries(result, args, cache, info);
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

/** 本人の項目のうち `fieldNames` のものを、引数の違うものも含めて読み直させる */
function refreshViewer(...fieldNames: string[]): UpdateResolver {
  return (_result, _args, cache) => {
    const viewer = cache.resolve("Query", "viewer") as string | null;
    if (!viewer) {
      return;
    }
    for (const { fieldName, fieldKey } of cache.inspectFields(viewer)) {
      if (fieldNames.includes(fieldName)) {
        cache.invalidate(viewer, fieldKey);
      }
    }
  };
}

/** 通知の一覧と、未読の件数。記録を書き込んで、通知が完了になるときにも使う */
const refreshNotifications = refreshViewer(
  "pendingNotifications",
  "resolvedNotifications",
  "unreadNotificationCount",
);

/** ごはんの記録の追加・編集で変わる、猫の一覧・グラフと、ごはんの時間の通知 */
const refreshFeedingRecords = updateAll<{ catId: string }>(
  refreshRecords("feedingRecords"),
  refreshCatList("feedingChart"),
  refreshCatList("recentFoodProducts"),
  refreshNotifications,
);

/** 症状の記録の追加・編集で変わる、猫の一覧と、症状の確認の通知 */
const refreshSymptoms = updateAll<{ catId: string }>(
  refreshRecords("symptoms"),
  refreshNotifications,
);

/** 猫をメモリーへ移す・戻すと、記念日と通知が変わる */
const refreshMemorialCat = updateAll<{ id: string }>(
  refreshEditedCat,
  refreshNotifications,
);

/**
 * 読んだことのある家・猫と `Query` の、`fieldNames` の項目をすべて読み直させる。書き込みの引数から、
 * どの家・猫が変わるかわからないときに使う
 */
function refreshEverywhere(fieldNames: readonly string[]): UpdateResolver {
  return (_result, _args, cache) => {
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
        } else if (fieldNames.includes(fieldName)) {
          cache.invalidate(parent, fieldKey);
        }
      }
    }
  };
}

/** 支出の一覧・合計・紐付けの候補など。支出は家に属し、関連するどの猫の一覧にも出る */
const refreshExpenses = refreshEverywhere([
  "expenses",
  "expenseMonths",
  ...CAT_SUMMARY_FIELDS,
  "linkableHospitalVisits",
  "linkableExpenses",
]);

/** ごはんの時間・商品とメモのラベルは家に属し、家のどの猫のハイライトにも使う */
const refreshHouseholdHighlights = refreshEverywhere(["highlights"]);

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

/** 掃除の記録は掃除対象に属し、前回の実施日・次回の予定日も変わる。掃除の通知も完了になる */
const refreshCleaningRecords = updateAll<{ catId: string }>(
  refreshType("CleaningTarget"),
  refreshCatSummaries,
  refreshNotifications,
);

/** 投薬実績は服薬予定に属す */
const refreshMedicationDoses = updateAll<{ catId: string }>(
  refreshType("Medication"),
  refreshCatSummaries,
);

/** 服薬予定の編集。服薬予定・服薬歴のどちらの一覧に入るかと、終わったかどうか（`isEnded` など）も変わる */
const refreshMedications = updateAll<{ catId: string }>(
  refreshCatList("medications"),
  refreshCatList("highlights"),
  refreshType("Medication"),
);

/** お問い合わせの続きを送る・終えると、一覧の並び・状態と、返信の通知が変わる */
const refreshInquiries = updateAll(
  refreshViewer("inquiries"),
  refreshNotifications,
);

/** ほかの端末をログアウトしたら、端末の一覧を読み直させる */
const refreshOtherLoginSessions: UpdateResolver<{
  logoutSession: { isCurrent?: boolean };
}> = (result, args, cache, info) => {
  if (!result.logoutSession.isCurrent) {
    refreshViewer("loginSessions")(result, args, cache, info);
  }
};

export const cacheOptions = {
  // 一覧の Connection・Edge・PageInfo は、書かなくても `id` のない型として扱われる
  keys: {
    AccessPermissions: embedded,
    AccountDeletionHousehold: embedded,
    AccountDeletionPlan: embedded,
    CatAccessPermissions: embedded,
    CatalogFoodProductSearchResult: embedded,
    CatalogPackageSize: embedded,
    CatNotificationSettings: embedded,
    CleaningCalendarDay: embedded,
    CleaningTargetNotificationSetting: embedded,
    CleaningTargetPreset: embedded,
    CreateApiTokenPayload: embedded,
    CreateHouseholdInvitationPayload: embedded,
    DeleteAccountPayload: embedded,
    EmailNotificationSettings: embedded,
    ExpenseCategoryTotal: embedded,
    ExpenseMonth: embedded,
    FeedingChartPoint: embedded,
    FeedingPresetItem: embedded,
    FeedingTotals: embedded,
    Highlight: embedded,
    HighlightBcsChart: embedded,
    HighlightChartDay: embedded,
    HighlightChartValue: embedded,
    HighlightColumn: embedded,
    HighlightColumnChart: embedded,
    HighlightComparisonChart: embedded,
    HighlightComparisonGroup: embedded,
    HighlightCountChart: embedded,
    HighlightDayChart: embedded,
    HighlightLine: embedded,
    HighlightLineBand: embedded,
    HighlightLineChart: embedded,
    HighlightLinePoint: embedded,
    HighlightListChart: embedded,
    HighlightListItem: embedded,
    HighlightMemoChart: embedded,
    HighlightProgressChart: embedded,
    HighlightRankingChart: embedded,
    HighlightShareChart: embedded,
    HighlightTimeChart: embedded,
    HighlightWeekdayChart: embedded,
    HospitalVisitCalendarDay: embedded,
    HouseholdAccessPermissions: embedded,
    HouseholdInvitationPreview: embedded,
    HouseholdMember: embedded,
    IssueCalendarFeedPayload: embedded,
    LogoutPayload: embedded,
    MarkNotificationsReadPayload: embedded,
    MediaSaveError: embedded,
    PoopChartPoint: embedded,
    RecordChange: embedded,
    RecordContributions: embedded,
    RecordContributor: embedded,
    RequestTestNotificationPayload: embedded,
    SaveAiConnectionPayload: embedded,
    SaveApiTokenPayload: embedded,
    SaveBrushingRecordPayload: embedded,
    SaveCatNotificationSettingsPayload: embedded,
    SaveCatPayload: embedded,
    SaveCleaningRecordPayload: embedded,
    SaveCleaningTargetPayload: embedded,
    SaveEmailNotificationSettingsPayload: embedded,
    SaveExpensePayload: embedded,
    SaveFeedingPresetPayload: embedded,
    SaveFeedingRecordPayload: embedded,
    SaveFeedingSchedulePayload: embedded,
    SaveFoodProductPayload: embedded,
    SaveHospitalVisitPayload: embedded,
    SaveHouseholdPayload: embedded,
    SaveInquiryPayload: embedded,
    SaveMedicationDosePayload: embedded,
    SaveMedicationPayload: embedded,
    SaveMemoLabelPayload: embedded,
    SaveMemoRecordPayload: embedded,
    SaveNotificationPayload: embedded,
    SavePoopRecordPayload: embedded,
    SavePushSubscriptionPayload: embedded,
    SaveRecordExportPayload: embedded,
    SaveShampooRecordPayload: embedded,
    SaveSymptomPayload: embedded,
    SaveViewerPayload: embedded,
    SaveVomitRecordPayload: embedded,
    SaveWeightRecordPayload: embedded,
    TimelineAdoption: embedded,
    TimelineBirthday: embedded,
    TimelineCalendarDay: embedded,
    TimelineMemorial: embedded,
    WeightChartPoint: embedded,
  },
  // union に入る型。渡さないと、`... on 型` に当てはまるかを、同じ名前の項目を持つかで推測するため、
  // `items` を持つ 2 種類のグラフのように似た型を取り違え、読んだ画面のデータがすべて null になる
  possibleTypes: {
    HighlightChart: [
      "HighlightBcsChart",
      "HighlightColumnChart",
      "HighlightComparisonChart",
      "HighlightCountChart",
      "HighlightDayChart",
      "HighlightLineChart",
      "HighlightListChart",
      "HighlightMemoChart",
      "HighlightProgressChart",
      "HighlightRankingChart",
      "HighlightShareChart",
      "HighlightTimeChart",
      "HighlightWeekdayChart",
    ],
    TimelineRecord: [
      "BrushingRecord",
      "CleaningRecord",
      "Expense",
      "FeedingRecord",
      "HospitalVisit",
      "MedicationDose",
      "MemoRecord",
      "PoopRecord",
      "ShampooRecord",
      "Symptom",
      "TimelineAdoption",
      "TimelineBirthday",
      "TimelineMemorial",
      "VomitRecord",
      "WaterRecord",
      "WeightRecord",
    ],
  },
  resolvers: {
    Query: {
      // 一覧などで読んだことのある猫は、詳細を初めて開いたときも、読み直すのを待たずに出す
      cat: (_parent, { id }) => ({ __typename: "Cat", id: id as string }),
    },
  },
  updates: {
    // 書き込みを足したら、応答だけでは直らない一覧をここに書く。なければ `() => {}` にする
    Mutation: {
      createCat: updateAll(refreshQuery("cats"), refreshHouseholdList("cats")),
      updateCat: refreshEditedCat,
      markCatNeutered: () => {},
      memorializeCat: refreshMemorialCat,
      restoreCatFromMemorial: refreshMemorialCat,
      deleteCat: updateAll(removeEntity("Cat"), refreshNotifications),

      createHousehold: refreshQuery("households"),
      updateHousehold: () => {},
      deleteHousehold: refreshAll,
      // 「家族の記録」のハイライトでは、今のメンバーの記録だけを数える
      removeHouseholdMember: updateAll(
        refreshHousehold,
        refreshHouseholdHighlights,
      ),
      transferHouseholdOwnership: refreshHousehold,
      leaveHousehold: refreshAll,
      acceptHouseholdInvitation: refreshAll,
      createHouseholdInvitation: refreshHousehold,
      revokeHouseholdInvitation: refreshHousehold,

      createFoodProduct: refreshHouseholdList("foodProducts"),
      // ハイライトには、商品の名前と、量の単位で分けた食べた量を出す
      updateFoodProduct: refreshHouseholdHighlights,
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

      createBrushingRecord: refreshRecords("brushingRecords"),
      updateBrushingRecord: refreshRecords("brushingRecords"),
      deleteBrushingRecord: removeFromCatList(
        "brushingRecords",
        "BrushingRecord",
      ),

      // 通知の設定にも、掃除対象ごとの項目がある
      createCleaningTarget: updateAll(
        refreshCatList("cleaningTargets"),
        refreshCatList("notificationSettings"),
        refreshCatList("highlights"),
      ),
      // 頻度を変えると、次回の予定日も変わる
      updateCleaningTarget: updateAll<{ catId: string }>(
        refreshType("CleaningTarget"),
        refreshCatList("highlights"),
      ),
      // 掃除対象の記録・通知も一緒に消える
      deleteCleaningTarget: updateAll<{ catId: string; id: string }>(
        removeEntity("CleaningTarget"),
        refreshType("CleaningRecord"),
        refreshCatSummaries,
        refreshNotifications,
      ),

      createCleaningRecord: refreshCleaningRecords,
      createCleaningRecordNow: refreshCleaningRecords,
      updateCleaningRecord: refreshCleaningRecords,
      deleteCleaningRecord: updateAll<{ catId: string; id: string }>(
        removeEntity("CleaningRecord"),
        refreshCleaningRecords,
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
        refreshNotifications,
      ),

      createFeedingPreset: refreshHouseholdList("feedingPresets"),
      updateFeedingPreset: () => {},
      deleteFeedingPreset: removeEntity("FeedingPreset"),

      createFeedingSchedule: updateAll(
        refreshHouseholdList("feedingSchedules"),
        refreshHouseholdHighlights,
      ),
      // 通知しないようにする・削除すると、その時間の未対応の通知も閉じる
      updateFeedingSchedule: updateAll(
        refreshNotifications,
        refreshHouseholdHighlights,
      ),
      deleteFeedingSchedule: updateAll(
        removeEntity("FeedingSchedule"),
        refreshNotifications,
        refreshHouseholdHighlights,
      ),

      createHospitalVisit: updateAll(
        refreshRecords("hospitalVisits"),
        refreshVisitSummaries,
      ),
      updateHospitalVisit: updateAll(
        refreshRecords("hospitalVisits"),
        refreshVisitSummaries,
      ),
      deleteHospitalVisit: updateAll(
        removeFromCatList("hospitalVisits", "HospitalVisit"),
        refreshVisitSummaries,
      ),

      createMemoLabel: refreshHouseholdList("memoLabels"),
      updateMemoLabel: refreshHouseholdHighlights,
      deleteMemoLabel: removeEntity("MemoLabel"),

      createMemoRecord: updateAll(
        refreshRecords("memoRecords"),
        refreshMemoLabels,
      ),
      updateMemoRecord: updateAll(
        refreshRecords("memoRecords"),
        refreshMemoLabels,
      ),
      deleteMemoRecord: updateAll(
        removeFromCatList("memoRecords", "MemoRecord"),
        refreshMemoLabels,
      ),

      createMedication: updateAll(
        refreshCatList("medications"),
        refreshCatList("highlights"),
      ),
      updateMedication: refreshMedications,
      deleteMedication: updateAll<{ catId: string; id: string }>(
        removeEntity("Medication"),
        refreshCatSummaries,
      ),
      archiveMedication: refreshMedications,
      restoreMedication: refreshMedications,

      createMedicationDose: refreshMedicationDoses,
      updateMedicationDose: refreshMedicationDoses,
      deleteMedicationDose: updateAll<{ catId: string; id: string }>(
        removeEntity("MedicationDose"),
        refreshMedicationDoses,
      ),

      createPoopRecord: updateAll(
        refreshRecords("poopRecords"),
        refreshCatList("poopChart"),
      ),
      updatePoopRecord: updateAll(
        refreshRecords("poopRecords"),
        refreshCatList("poopChart"),
      ),
      deletePoopRecord: updateAll(
        removeFromCatList("poopRecords", "PoopRecord"),
        refreshCatList("poopChart"),
      ),

      createShampooRecord: refreshRecords("shampooRecords"),
      updateShampooRecord: refreshRecords("shampooRecords"),
      deleteShampooRecord: removeFromCatList("shampooRecords", "ShampooRecord"),

      createSymptom: refreshSymptoms,
      updateSymptom: refreshSymptoms,
      deleteSymptom: updateAll(
        removeFromCatList("symptoms", "Symptom"),
        refreshNotifications,
      ),

      createVomitRecord: refreshRecords("vomitRecords"),
      updateVomitRecord: refreshRecords("vomitRecords"),
      deleteVomitRecord: removeFromCatList("vomitRecords", "VomitRecord"),

      createWaterRecord: refreshRecords("waterRecords"),
      updateWaterRecord: refreshRecords("waterRecords"),
      deleteWaterRecord: removeFromCatList("waterRecords", "WaterRecord"),

      createWeightRecord: updateAll(
        refreshRecords("weightRecords"),
        refreshCatList("weightChart"),
      ),
      updateWeightRecord: updateAll(
        refreshRecords("weightRecords"),
        refreshCatList("weightChart"),
      ),
      deleteWeightRecord: updateAll(
        removeFromCatList("weightRecords", "WeightRecord"),
        refreshCatList("weightChart"),
      ),

      markNotificationDone: refreshNotifications,
      dismissNotification: refreshNotifications,
      snoozeNotification: refreshNotifications,
      // 掃除の記録・症状も一緒に変わる。どの猫のものかは、書き込みの引数からわからない
      markCleaningNotificationDone: refreshAll,
      resolveSymptomNotification: refreshAll,
      // 既読かどうかは応答でわかる
      markNotificationsRead: refreshViewer("unreadNotificationCount"),
      // 「シャンプーの時期」などの期間を、ハイライトにも使う
      updateCatNotificationSettings: refreshCatList("highlights"),
      setEmailNotificationEnabled: refreshViewer("emailNotificationSettings"),
      requestTestEmail: () => {},
      subscribeToPush: () => {},
      unsubscribeFromPush: () => {},
      requestTestPush: () => {},

      // 名前とアイコンは、家のメンバーの一覧にも出る
      updateViewer: refreshType("Household"),
      // この端末のログアウト・アカウントの削除では、何も読み直さない。読み直すとログインが切れたエラーになり、応答の `redirectTo` より先に
      // ログイン画面へ移ってしまう。画面は `redirectTo` へページごと移り、読んだデータも残らない
      logout: () => {},
      logoutAllDevices: () => {},
      deleteAccount: () => {},
      logoutSession: refreshOtherLoginSessions,

      createInquiry: refreshViewer("inquiries"),
      // 返信の通知も完了になる
      sendInquiryMessage: refreshInquiries,
      closeInquiry: refreshInquiries,

      // 同じアプリとのほかの接続とも、範囲を共有することがある
      updateAiConnectionPermissions: refreshType("AiConnection"),
      revokeAiConnection: removeEntity("AiConnection"),
      createApiToken: refreshViewer("apiTokens"),
      updateApiToken: () => {},
      updateApiTokenPermissions: () => {},
      deleteApiToken: removeEntity("ApiToken"),

      issueCalendarFeed: refreshViewer("calendarFeed"),
      deleteCalendarFeed: refreshViewer("calendarFeed"),

      requestRecordExport: refreshHouseholdList("recordExports"),
      deleteRecordExport: removeEntity("RecordExport"),
    },
  },
} satisfies Partial<CacheExchangeOpts>;

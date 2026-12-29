/*
 * API で使える Query・Mutation の項目の一覧。ヘルプの「APIの使い方」に載せる。
 * スキーマ（`schema.external.graphql`）と過不足がないことは、`./operations.test.ts` で確かめる
 */

export type ApiOperation = {
  /** GraphQL の項目の名前 */
  name: string;
  kind: "query" | "mutation";
  summary: string;
};

export type ApiOperationGroup = { label: string; operations: ApiOperation[] };

const query = (name: string, summary: string): ApiOperation => ({
  name,
  kind: "query",
  summary,
});
const mutation = (name: string, summary: string): ApiOperation => ({
  name,
  kind: "mutation",
  summary,
});

/** 記録の種類ごとの、項目の名前の一部。一覧は `cat` の項目で読む */
const RECORDS = [
  { field: "feedingRecord", name: "FeedingRecord", label: "ごはんの記録" },
  { field: "poopRecord", name: "PoopRecord", label: "うんちの記録" },
  { field: "weightRecord", name: "WeightRecord", label: "体重の記録" },
  { field: "vomitRecord", name: "VomitRecord", label: "嘔吐の記録" },
  { field: "waterRecord", name: "WaterRecord", label: "飲水の記録" },
  { field: "shampooRecord", name: "ShampooRecord", label: "シャンプーの記録" },
  {
    field: "brushingRecord",
    name: "BrushingRecord",
    label: "ブラッシングの記録",
  },
  { field: "cleaningRecord", name: "CleaningRecord", label: "掃除の記録" },
  { field: "symptom", name: "Symptom", label: "症状の記録" },
  { field: "medicationDose", name: "MedicationDose", label: "投薬の記録" },
  { field: "hospitalVisit", name: "HospitalVisit", label: "通院の記録" },
  { field: "expense", name: "Expense", label: "支出の記録" },
  { field: "memoRecord", name: "MemoRecord", label: "メモ" },
];

export const API_OPERATION_GROUPS: ApiOperationGroup[] = [
  {
    label: "ねこ",
    operations: [
      query("cats", "ねこの一覧を取得"),
      query("cat", "ねこのプロフィール・記録の一覧・タイムラインなどを取得"),
      mutation("createCat", "ねこを追加"),
      mutation("updateCat", "ねこのプロフィールを編集"),
      mutation("updateCatNotificationSettings", "ねこの通知の設定を変更"),
    ],
  },
  {
    label: "記録",
    operations: [
      ...RECORDS.flatMap(({ field, name, label }) => [
        query(field, `${label}を 1 件取得`),
        mutation(`create${name}`, `${label}を追加`),
        mutation(`update${name}`, `${label}を編集`),
      ]),
      query("cleaningTarget", "掃除対象を 1 件取得"),
      query("medication", "服薬予定を 1 件取得"),
    ],
  },
  {
    label: "メモのラベル",
    operations: [
      mutation("createMemoLabel", "メモのラベルを追加"),
      mutation("updateMemoLabel", "メモのラベルを編集"),
      mutation("deleteMemoLabel", "メモのラベルを削除"),
    ],
  },
  {
    label: "家",
    operations: [
      query("households", "家の一覧を取得"),
      query(
        "household",
        "家のメンバー・ごはん商品・プリセット・ごはんの時間・メモのラベルなどを取得",
      ),
      mutation("updateHousehold", "家の名前を変更"),
      mutation("removeHouseholdMember", "家のメンバーを外す"),
      mutation("transferHouseholdOwnership", "家のオーナーを移譲"),
      mutation("createHouseholdInvitation", "家への招待 URL を発行"),
      mutation("revokeHouseholdInvitation", "家への招待 URL を無効化"),
    ],
  },
  {
    label: "ごはん",
    operations: [
      query("foodProduct", "ごはん商品を 1 件取得"),
      mutation("createFoodProduct", "ごはん商品を追加"),
      mutation("updateFoodProduct", "ごはん商品を編集"),
      query("feedingPreset", "ごはんのプリセットを 1 件取得"),
      mutation("createFeedingPreset", "ごはんのプリセットを追加"),
      mutation("updateFeedingPreset", "ごはんのプリセットを編集"),
      mutation("deleteFeedingPreset", "ごはんのプリセットを削除"),
      mutation("createFeedingSchedule", "ごはんの時間を追加"),
      mutation("updateFeedingSchedule", "ごはんの時間を編集"),
      mutation("deleteFeedingSchedule", "ごはんの時間を削除"),
    ],
  },
  {
    label: "そのほか",
    operations: [
      query("viewer", "トークンを発行したユーザーの名前を取得"),
      query(
        "searchCatalogFoodProducts",
        "共通のごはん商品を検索（管理者だけ）",
      ),
      query("catalogFoodProduct", "共通のごはん商品を 1 件取得（管理者だけ）"),
    ],
  },
];

/** ヘルプに載せる例。`./operations.test.ts` で、スキーマに合っているかを確かめる */
export const API_QUERY_EXAMPLE = "{ cats { id name } }";

export const API_MUTATION_EXAMPLE = `mutation ($catId: ID!, $input: CreateWeightRecordInput!) {
  createWeightRecord(catId: $catId, input: $input) {
    record { id catWeightKg }
  }
}`;

export const API_MUTATION_EXAMPLE_VARIABLES = {
  catId: "<ねこのID>",
  input: {
    inputMethod: "DIRECT",
    catWeightKg: 4.2,
    occurredDate: "2026-12-29",
    occurredTime: "10:00",
  },
};

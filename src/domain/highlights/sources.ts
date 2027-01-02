import type {
  BrushingRecord,
  CleaningTarget,
  ExpenseRecord,
  FeedingSchedule,
  FoodProduct,
  HospitalVisit,
  Medication,
  MedicationDose,
  PoopRecord,
  Symptom,
  VomitRecord,
  WaterRecord,
  WeightRecord,
} from "@/db/schema";
import type { FeedingEstimateRecord } from "@/domain/feeding-records/calculations";
import type { ResolvedNotificationSettings } from "@/domain/notifications/rules";
import type { SymptomStatusChange } from "@/domain/symptoms/statusChange";

/** ごはんの記録を読む日数。きょうと、きのうまでの 30 日 */
export const FEEDING_RECORD_DAYS = 1 + 30;

/** 日ごとのカロリーを使う日数。きのうを含む */
export const CALORIE_DAYS = 90;

/** 1 日のカロリーの合計 */
export type HighlightCalorieDay = {
  /** YYYY-MM-DD */
  date: string;
  kcal: number;
  /** その日の、いちばん新しい記録の日時 */
  latestAt: Date;
};

/** 月ごとの平均を読む月の数。きのうの月を含む */
export const HIGHLIGHT_MONTHS = 12;

/** 1 か月の、1 日あたりの平均。1 日の合計がわからない日と、記録のない日は数えない */
export type MonthlyAverage = {
  /** YYYY-MM */
  month: string;
  average: number;
  /** 平均に入れた日の数 */
  dayCount: number;
  /** 平均に入れた記録のうち、いちばん新しいものの日時 */
  latestAt: Date;
};

/** 1 回のごはん */
export type HighlightFeedingRecord = {
  occurredAt: Date;
  items: HighlightFeedingItem[];
};

/** 1 回のごはんの、商品ごとの明細 */
export type HighlightFeedingItem = FeedingEstimateRecord["items"][number] &
  Pick<FoodProduct, "textureType" | "nutritionType"> & {
    foodProductName: string;
    /** 残した量（商品の単位）。あいまいモードでは推定した量で、推定できなければ null */
    leftoverAmount: number | null;
  };

/** はじめて記録したごはん商品を伝える日数 */
export const NEW_FOOD_PRODUCT_DAYS = 14;

/** はじめて記録したごはん商品 */
export type NewFoodProduct = {
  name: string;
  /** この商品を、はじめて記録した日時 */
  startedAt: Date;
  /** この商品を記録した日付（YYYY-MM-DD）。重複はなく、順番は決まっていない */
  fedDates: readonly string[];
  /** 商品を問わず、この猫のごはんをはじめて記録した日時 */
  feedingSince: Date;
};

/** うんちの記録を読む日数。きょうを含む */
export const POOP_RECORD_DAYS = 30;

/** 1 回のうんち */
export type HighlightPoopRecord = Pick<
  PoopRecord,
  | "occurredAt"
  | "consistency"
  | "amount"
  | "color"
  | "hasBlood"
  | "hasForeignObject"
>;

/** 水の記録を読む日数。きょうと、きのうまでの 4 週間 */
export const WATER_RECORD_DAYS = 1 + 28;

/** 1 回の水 */
export type HighlightWaterRecord = Pick<
  WaterRecord,
  | "occurredAt"
  | "estimatedIntakeMl"
  | "hasSpill"
  | "wasWaterChanged"
  | "subjectiveAmount"
>;

/** 1 回の体重測定 */
export type HighlightWeightRecord = Pick<
  WeightRecord,
  "occurredAt" | "catWeightKg" | "bcs"
>;

/** 1 回の嘔吐 */
export type HighlightVomitRecord = Pick<
  VomitRecord,
  "occurredAt" | "hasBlood" | "hasForeignObject"
> & {
  /** 嘔吐の前（同じ時刻を含む）に、最後に食べたごはんの日時。すべて残したごはんは数えない。なければ null */
  lastFedAt: Date | null;
};

/** 1 つの症状。`status` は今の状態 */
export type HighlightSymptom = Pick<
  Symptom,
  "id" | "symptomType" | "onsetAt" | "status"
>;

/** 症状の状態が変わったこと。`changedAt` は、発症日時と比べられるよう naive UTC にそろえてある */
export type HighlightSymptomStatusChange = SymptomStatusChange & {
  symptomId: string;
};

/** 1 つの服薬予定。`symptomId` は、ひもづく症状の ID で、なければ null */
export type HighlightMedication = Pick<
  Medication,
  | "id"
  | "symptomId"
  | "name"
  | "dosesPerDay"
  | "startDate"
  | "endDate"
  | "archivedAt"
>;

/** 投薬の記録を読む日数。きょうと、きのうまでの 14 日 */
export const MEDICATION_DOSE_DAYS = 1 + 14;

/** 1 回の投薬 */
export type HighlightMedicationDose = Pick<
  MedicationDose,
  "medicationId" | "occurredAt" | "wasAdministered"
>;

/** 最後まであげたことを、終了予定日の次の日から伝える日数 */
export const ENDED_MEDICATION_DAYS = 7;

/** 終わった薬を、1 日に何回あげたか */
export type EndedMedicationDay = {
  medicationId: string;
  /** YYYY-MM-DD */
  date: string;
  count: number;
  /** その日の、いちばん新しい記録の日時 */
  latestAt: Date;
};

/** 1 回の通院の記録 */
export type HighlightHospitalVisit = Pick<
  HospitalVisit,
  "visitedAt" | "reason" | "nextVisitAt"
> & {
  /** ひもづく症状の名前。なければ null */
  symptomType: string | null;
  /** 病院代としてひもづく支出。なければ null。いくつもの通院で、1 件の支出を分け合うことがある */
  expense: Pick<ExpenseRecord, "id" | "amountYen"> | null;
};

/**
 * 支出を読む月の数。今月と 1 年前の同じ月に、その前の月を足す。1 年前の月が、支出の記録を始めた月かどうかを
 * 見分けるため
 */
export const EXPENSE_RECORD_MONTHS = 1 + 12 + 1;

/** 1 件の支出 */
export type HighlightExpense = Pick<
  ExpenseRecord,
  "spentAt" | "amountYen" | "category"
>;

/** 1 回のブラッシング。`shedAmount`・`durationMinutes` は、入力していなければ null */
export type HighlightBrushingRecord = Pick<
  BrushingRecord,
  "performedAt" | "shedAmount" | "durationMinutes" | "hasMats" | "hasSkinIssue"
>;

/** 最近のメモを数える日数。きょうを含む */
export const MEMO_RECENT_DAYS = 30;

/** 「1年前のきょうのメモがあります」で、さかのぼる年数 */
export const MEMO_YEARS_AGO = [1, 2] as const;

/** 1 件のメモ */
export type HighlightMemo = {
  /** 残した日付。日付を残さないメモは、一覧と同じく作成した日時（日本時間）にする */
  at: Date;
  hasDate: boolean;
  content: string;
  /** 付いているラベルの名前。作った順 */
  labelNames: readonly string[];
};

/** ラベルの付いたメモの数が、区切りの数になったことを伝える日数。きょうを含む */
export const MEMO_LABEL_RECENT_DAYS = 7;

/** この猫のメモに付いているラベル。件数は、この猫のメモだけを数える */
export type HighlightMemoLabel = {
  name: string;
  /** きょうまでのメモの数 */
  count: number;
  /** そのうち、きょうまでの `MEMO_LABEL_RECENT_DAYS` 日間より前のものの数 */
  previousCount: number;
  /** いちばん新しいメモの日時 */
  latestAt: Date;
};

/** 記録の続き・記録の数が区切りに達したことを伝える日数。達した日を含む */
export const RECORD_MILESTONE_SHOWN_DAYS = 7;

/** 伝える、記録を続けた日数の区切り。長い順 */
export const RECORD_STREAK_MILESTONES = [365, 100, 30, 7] as const;

/** 記録のある日付を読む日数。きょうを含む。いちばん長い区切りに達してから、伝え終わったとわかるまで */
export const RECORDED_DATE_DAYS =
  RECORD_STREAK_MILESTONES[0] + RECORD_MILESTONE_SHOWN_DAYS;

/** 伝える、記録の数の区切り。大きい順 */
export const RECORD_COUNT_MILESTONES = [1000, 500, 100] as const;

/**
 * この猫のきょうまでの記録の数。いちばん大きい区切り（`RECORD_COUNT_MILESTONES`）まで数えたら、それより多くても
 * 数えるのをやめる
 */
export type HighlightRecordCounts = {
  total: number;
  /** そのうち、きょうまでの `RECORD_MILESTONE_SHOWN_DAYS` 日間より前に、記録を付けたもの */
  previous: number;
};

/** 家族が付けた記録を数える日数。きょうを含む */
export const FAMILY_RECORD_DAYS = 30;

/** 今の家のメンバーが付けた、この猫の記録。人ごとの件数は、画面にも応答にも出さないため、ここにも含めない */
export type HighlightFamilyRecords = {
  /** 記録を付けた人の数。AI との接続・API から付けた分は、操作したユーザーのものとして数える */
  memberCount: number;
  recordCount: number;
  /** いちばん新しい記録の日時 */
  latestAt: Date;
};

/** 掃除の記録を読む日数。きょうを含む */
export const CLEANING_RECORD_DAYS = 30;

/** 掃除対象と、その実施日時 */
export type HighlightCleaningTarget = Pick<
  CleaningTarget,
  "id" | "name" | "frequencyValue" | "frequencyUnit"
> & {
  /** 対象を追加した日時。記録の日時と比べられるよう naive UTC にそろえてある */
  createdAt: Date;
  /**
   * 前回の実施日時。記録がなければ null。次の予定日が掃除の画面・通知と同じになるよう、`performedAts` と違い、
   * 先の日付で入力された記録も含む
   */
  lastPerformedAt: Date | null;
  /**
   * きょうまでの実施日時。古い順。`CLEANING_RECORD_DAYS` 日間のものすべてと、それより前のものを、ふだんの間隔を
   * 求めるのに足りるだけ含む
   */
  performedAts: readonly Date[];
};

/**
 * ハイライトを決めるのに使う、1 匹の猫の記録と設定。どのカードからも使えるよう、カードごとではなく
 * 記録ごとに 1 つにする。読み取りは `src/infrastructure/highlights/sources/` に書く
 */
export type HighlightSources = {
  /** 通知の設定。掃除対象ごとの設定（`cleaningDue`）は、保存したものだけを含む。ないものはオン */
  notificationSettings: ResolvedNotificationSettings;
  /** きょうまでの `FEEDING_RECORD_DAYS` 日間の、ごはんの記録。順番は決まっていない */
  feedingRecords: readonly HighlightFeedingRecord[];
  /**
   * きのうまでの `CALORIE_DAYS` 日間のうち、`feedingRecords` より前の、日ごとのカロリー。`feedingRecords` の分と合わせて
   * `toDailyCalories` で使う。基準量のない記録がある日は含まない。順番は決まっていない
   */
  earlierCalorieDays: readonly HighlightCalorieDay[];
  /**
   * きのうまでの `HIGHLIGHT_MONTHS` か月の、月ごとのカロリー。基準量のない記録がある日は数えず、数える日のない月は
   * 含まない。順番は決まっていない
   */
  feedingMonths: readonly MonthlyAverage[];
  /** 猫のいる家の「ごはんの時間」。順番は決まっていない */
  feedingSchedules: readonly Pick<
    FeedingSchedule,
    "time" | "remindIfNotRecorded"
  >[];
  /** きょうまでの `NEW_FOOD_PRODUCT_DAYS` 日間に、はじめて記録したごはん商品。新しく始めた順 */
  newFoodProducts: readonly NewFoodProduct[];
  /** きょうまでの `POOP_RECORD_DAYS` 日間の、うんちの記録。古い順 */
  poopRecords: readonly HighlightPoopRecord[];
  /** きょうまでの `WATER_RECORD_DAYS` 日間の、水の記録。古い順 */
  waterRecords: readonly HighlightWaterRecord[];
  /**
   * きのうまでの `HIGHLIGHT_MONTHS` か月の、月ごとの飲んだ量（ml）。残量のない記録がある日は数えず、数える日のない月は
   * 含まない。順番は決まっていない
   */
  waterMonths: readonly MonthlyAverage[];
  /** 体重の記録。古い順で、きょうまでのもの */
  weightRecords: readonly HighlightWeightRecord[];
  /** 嘔吐の記録。古い順で、きょうまでのもの */
  vomitRecords: readonly HighlightVomitRecord[];
  /** 症状の記録。発症の古い順で、きょうまでに発症したもの */
  symptoms: readonly HighlightSymptom[];
  /**
   * 症状の状態の変化。古い順。`symptoms` にない症状のものを含むことがある。残し始める前に変わったものは含まないため、
   * 状態が変わっていても、ここにない症状がある
   */
  symptomStatusChanges: readonly HighlightSymptomStatusChange[];
  /** 服薬予定。始める日の古い順で、これから始めるものと、服薬歴に入ったものも含む */
  medications: readonly HighlightMedication[];
  /** きょうまでの `MEDICATION_DOSE_DAYS` 日間の、投薬の記録。古い順で、あげられなかった記録も含む */
  medicationDoses: readonly HighlightMedicationDose[];
  /**
   * 終了予定日が、きのうまでの `ENDED_MEDICATION_DAYS` 日間の薬を、日ごとにあげた回数。始めた日から終了予定日までの分で、
   * あげた記録のない日は含まない。順番は決まっていない
   */
  endedMedicationDays: readonly EndedMedicationDay[];
  /** 通院の記録。古い順で、きょうまでのもの */
  hospitalVisits: readonly HighlightHospitalVisit[];
  /**
   * きょうの月までの `EXPENSE_RECORD_MONTHS` か月の、この猫が関連する猫に含まれる支出。古い順で、きょうまでのもの。
   * ほかの猫と分け合っている支出も、全額のまま含む
   */
  expenses: readonly HighlightExpense[];
  /** きょうの月までの `HIGHLIGHT_MONTHS` か月の、ブラッシングの記録。古い順で、きょうまでのもの */
  brushingRecords: readonly HighlightBrushingRecord[];
  /** シャンプーした日時。古い順で、きょうまでのもの */
  shampooPerformedAts: readonly Date[];
  /** 有効な掃除対象。掃除の画面と同じ順 */
  cleaningTargets: readonly HighlightCleaningTarget[];
  /**
   * きょうまでのメモのうち、カードに使うもの。一覧と逆の、古い順。毎日残すこともあるため、すべてではなく、きょうまでの
   * `MEMO_RECENT_DAYS` 日間・`MEMO_YEARS_AGO` 年前のきょうの前後 1 日（`aroundYearsAgo`）・いちばん古い 1 件だけを含む。
   * いちばん古いものは必ず含むため、先頭が、はじめてのメモになる
   */
  memos: readonly HighlightMemo[];
  /** この猫のきょうまでのメモに付いているラベル。作った順 */
  memoLabels: readonly HighlightMemoLabel[];
  /**
   * きょうまでの `RECORDED_DATE_DAYS` 日間の、記録のある日付（YYYY-MM-DD）。重複はなく、順番は決まっていない。
   * 「記録」は、タイムラインに出る記録と同じ。家に属する支出は含まない
   */
  recordedDates: readonly string[];
  /** 記録の数。`recordedDates` と同じ種類の記録を数える */
  recordCounts: HighlightRecordCounts;
  /**
   * 日時がきょうまでの `FAMILY_RECORD_DAYS` 日間に入る、家族が付けた記録。`recordedDates` と同じ種類の記録を数える。
   * 1 件もなければ null
   */
  familyRecords: HighlightFamilyRecords | null;
};

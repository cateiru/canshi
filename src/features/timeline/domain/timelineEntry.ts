import type {
  BrushingRecord,
  CleaningRecord,
  ExpenseRecord,
  FeedingMode,
  FoodAmountUnit,
  GivenAmountLevel,
  HospitalVisit,
  LeftoverLevel,
  MedicationDose,
  MemoRecord,
  PoopRecord,
  RecordChangeLogRecordType,
  ShampooRecord,
  Symptom,
  VomitRecord,
  WaterRecord,
  WeightRecord,
} from "@/db/schema";
import type { MediaAssetView } from "@/features/media/domain/view";
import type { MemoLabelView } from "@/features/memo-records/domain/memoLabel";
import type {
  TimelineAdoptionRecord,
  TimelineBirthdayRecord,
  TimelineMemorialRecord,
} from "./anniversaries";

/*
 * タイムラインのエントリ（読み取りのモデル）。猫の記録と記念日を、発生日時の順に並べて表示する
 */

/**
 * 記録ではなく、猫の生年月日・お迎え日・メモリーへ移した日から求める記念日の種別。
 * カレンダーの1日のアイコンは表示数に上限があるため、記録より先に並べて必ず見えるようにする
 */
export const TIMELINE_ANNIVERSARY_TYPES = [
  "memorial",
  "birthday",
  "adoption",
] as const;

export type TimelineAnniversaryType =
  (typeof TIMELINE_ANNIVERSARY_TYPES)[number];

export const TIMELINE_RECORD_TYPES = [
  ...TIMELINE_ANNIVERSARY_TYPES,
  "feeding",
  "poop",
  "weight",
  "vomit",
  "water",
  "shampoo",
  "brushing",
  "cleaning",
  "symptom",
  "medicationDose",
  "hospitalVisit",
  "expense",
  "memo",
] as const;

export type TimelineRecordType = (typeof TIMELINE_RECORD_TYPES)[number];

/** 記念日ではない、D1 に保存した記録の種別 */
export type TimelineSourceType = Exclude<
  TimelineRecordType,
  TimelineAnniversaryType
>;

export function isTimelineAnniversaryType(
  type: TimelineRecordType,
): type is TimelineAnniversaryType {
  return (TIMELINE_ANNIVERSARY_TYPES as readonly string[]).includes(type);
}

/**
 * 記録の種別ごとの、記録の履歴（`record_change_logs`）での種類。作成・編集した人の表示に使う。
 * 記念日は記録ではないため持たない
 */
export const TIMELINE_RECORD_CHANGE_LOG_TYPES: Readonly<
  Record<TimelineSourceType, RecordChangeLogRecordType>
> = {
  feeding: "feeding_record",
  poop: "poop_record",
  weight: "weight_record",
  vomit: "vomit_record",
  water: "water_record",
  shampoo: "shampoo_record",
  brushing: "brushing_record",
  cleaning: "cleaning_record",
  symptom: "symptom",
  medicationDose: "medication_dose",
  hospitalVisit: "hospital_visit",
  expense: "expense",
  memo: "memo_record",
};

/** エントリの記録の、記録の履歴での種類。記念日なら null */
export function getTimelineRecordChangeLogType(
  type: TimelineRecordType,
): RecordChangeLogRecordType | null {
  return isTimelineAnniversaryType(type)
    ? null
    : TIMELINE_RECORD_CHANGE_LOG_TYPES[type];
}

type TimelineEntryOf<T extends TimelineRecordType, R> = {
  id: string;
  type: T;
  occurredAt: Date;
  record: R;
  /** エントリに紐付く写真・動画（添付に対応していない種別は常に空） */
  media: MediaAssetView[];
};

export type TimelineFeedingItem = {
  id: string;
  foodProductId: string;
  foodProductName: string;
  /** 商品の量の単位（g・ml）。量・推定摂取量はこの単位の値 */
  amountUnit: FoodAmountUnit;
  /** 量った量（商品の単位。g か ml）。あいまいモードの記録では null */
  givenAmountG: number | null;
  leftoverAmountG: number | null;
  /** 推定値。基準量のないあいまいモードの商品では null */
  estimatedIntakeG: number | null;
  estimatedKcal: number | null;
  /** 段階での量。厳格モードの記録では null */
  givenAmountLevel: GivenAmountLevel | null;
  leftoverLevel: LeftoverLevel | null;
  /** あいまいモードの基準量（商品の単位）。厳格モード・基準量のない商品では null */
  baseAmount: number | null;
};

export type TimelineFeedingRecord = {
  id: string;
  catId: string;
  occurredAt: Date;
  mode: FeedingMode;
  /** あいまいモードの増減率（%）。厳格モード・増減率を持つ前の記録では null */
  givenAmountRate: number | null;
  leftoverRate: number | null;
  memo: string | null;
  items: TimelineFeedingItem[];
};

/** メモの記録。日付を残したものだけがタイムラインに載る */
export type TimelineMemoRecord = MemoRecord & {
  recordedAt: Date;
  labels: MemoLabelView[];
};

export type TimelineEntry =
  | TimelineEntryOf<"memorial", TimelineMemorialRecord>
  | TimelineEntryOf<"birthday", TimelineBirthdayRecord>
  | TimelineEntryOf<"adoption", TimelineAdoptionRecord>
  | TimelineEntryOf<"feeding", TimelineFeedingRecord>
  | TimelineEntryOf<"poop", PoopRecord>
  | TimelineEntryOf<"weight", WeightRecord>
  | TimelineEntryOf<"vomit", VomitRecord>
  | TimelineEntryOf<"water", WaterRecord>
  | TimelineEntryOf<"shampoo", ShampooRecord>
  | TimelineEntryOf<"brushing", BrushingRecord>
  | TimelineEntryOf<"cleaning", CleaningRecord & { cleaningTargetName: string }>
  | TimelineEntryOf<"symptom", Symptom>
  | TimelineEntryOf<
      "medicationDose",
      MedicationDose & { medicationName: string }
    >
  | TimelineEntryOf<"hospitalVisit", HospitalVisit>
  | TimelineEntryOf<"expense", ExpenseRecord>
  | TimelineEntryOf<"memo", TimelineMemoRecord>;

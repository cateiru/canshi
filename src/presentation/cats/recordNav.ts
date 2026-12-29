import {
  BroomIcon,
  BrushingIcon,
  ExpenseIcon,
  FeedingIcon,
  HospitalIcon,
  MedicationIcon,
  MemoIcon,
  PoopIcon,
  ShampooIcon,
  SymptomIcon,
  VomitIcon,
  WaterIcon,
  WeightIcon,
} from "@canshi/shared/ui/RecordIcons";
import type { IconType } from "react-icons";
import { TbTimeline } from "react-icons/tb";
import type { TimelineSourceType } from "@/domain/timeline/timelineEntry";

export type RecordNavItem = {
  /** 記録の種別。タイムラインのように、1 つの種別の一覧ではないものには付けない */
  recordType?: TimelineSourceType;
  href: (catId: string) => string;
  icon: IconType;
  label: string;
};

/**
 * 猫詳細ページに表示する記録機能への導線。各記録機能の PR で追記する。
 */
export const RECORD_NAV_ITEMS: RecordNavItem[] = [
  {
    href: (catId) => `/cats/${catId}/timeline`,
    icon: TbTimeline,
    label: "タイムライン",
  },
  {
    recordType: "feeding",
    href: (catId) => `/cats/${catId}/feeding-records`,
    icon: FeedingIcon,
    label: "ごはん記録",
  },
  {
    recordType: "poop",
    href: (catId) => `/cats/${catId}/poop-records`,
    icon: PoopIcon,
    label: "うんち記録",
  },
  {
    recordType: "weight",
    href: (catId) => `/cats/${catId}/weight-records`,
    icon: WeightIcon,
    label: "体重記録",
  },
  {
    recordType: "vomit",
    href: (catId) => `/cats/${catId}/vomit-records`,
    icon: VomitIcon,
    label: "嘔吐記録",
  },
  {
    recordType: "water",
    href: (catId) => `/cats/${catId}/water-records`,
    icon: WaterIcon,
    label: "水の記録",
  },
  {
    recordType: "shampoo",
    href: (catId) => `/cats/${catId}/shampoo-records`,
    icon: ShampooIcon,
    label: "シャンプー記録",
  },
  {
    recordType: "brushing",
    href: (catId) => `/cats/${catId}/brushing-records`,
    icon: BrushingIcon,
    label: "ブラッシング記録",
  },
  {
    recordType: "cleaning",
    href: (catId) => `/cats/${catId}/cleaning`,
    icon: BroomIcon,
    label: "掃除記録",
  },
  {
    recordType: "symptom",
    href: (catId) => `/cats/${catId}/symptoms`,
    icon: SymptomIcon,
    label: "症状記録",
  },
  {
    recordType: "medicationDose",
    href: (catId) => `/cats/${catId}/medications`,
    icon: MedicationIcon,
    label: "服薬記録",
  },
  {
    recordType: "hospitalVisit",
    href: (catId) => `/cats/${catId}/hospital-visits`,
    icon: HospitalIcon,
    label: "通院記録",
  },
  {
    recordType: "expense",
    href: (catId) => `/cats/${catId}/expenses`,
    icon: ExpenseIcon,
    label: "支出記録",
  },
  {
    recordType: "memo",
    href: (catId) => `/cats/${catId}/memo-records`,
    icon: MemoIcon,
    label: "メモ",
  },
];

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
import type { RecordPage } from "@/features/shared/recordIconTransition";

export type RecordNavItem = {
  page: RecordPage;
  icon: IconType;
  label: string;
};

/** 猫の記録のページのパス */
export function recordPagePath(catId: string, page: RecordPage): string {
  return `/cats/${catId}/${page}`;
}

/**
 * 猫詳細ページに表示する記録機能への導線。各記録機能の PR で追記する。
 */
export const RECORD_NAV_ITEMS: RecordNavItem[] = [
  {
    page: "timeline",
    icon: TbTimeline,
    label: "タイムライン",
  },
  {
    page: "feeding-records",
    icon: FeedingIcon,
    label: "ごはん記録",
  },
  {
    page: "poop-records",
    icon: PoopIcon,
    label: "うんち記録",
  },
  {
    page: "weight-records",
    icon: WeightIcon,
    label: "体重記録",
  },
  {
    page: "vomit-records",
    icon: VomitIcon,
    label: "嘔吐記録",
  },
  {
    page: "water-records",
    icon: WaterIcon,
    label: "水の記録",
  },
  {
    page: "shampoo-records",
    icon: ShampooIcon,
    label: "シャンプー記録",
  },
  {
    page: "brushing-records",
    icon: BrushingIcon,
    label: "ブラッシング記録",
  },
  {
    page: "cleaning",
    icon: BroomIcon,
    label: "掃除記録",
  },
  {
    page: "symptoms",
    icon: SymptomIcon,
    label: "症状記録",
  },
  {
    page: "medications",
    icon: MedicationIcon,
    label: "服薬記録",
  },
  {
    page: "hospital-visits",
    icon: HospitalIcon,
    label: "通院記録",
  },
  {
    page: "expenses",
    icon: ExpenseIcon,
    label: "支出記録",
  },
  {
    page: "memo-records",
    icon: MemoIcon,
    label: "メモ",
  },
];

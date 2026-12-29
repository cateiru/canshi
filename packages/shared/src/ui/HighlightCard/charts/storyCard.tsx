import type { Decorator } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import {
  AdoptionIcon,
  BirthdayIcon,
  BroomIcon,
  BrushingIcon,
  CalendarFeedIcon,
  ExpenseIcon,
  FeedingIcon,
  HospitalIcon,
  MedicationIcon,
  MemoIcon,
  PoopIcon,
  ShampooIcon,
  SymptomIcon,
  VomitIcon,
  WeightIcon,
} from "../../RecordIcons/RecordIcons";
import { HighlightCard } from "../HighlightCard";

const RECORDS = {
  adoption: { name: "お迎え", icon: AdoptionIcon },
  birthday: { name: "誕生日", icon: BirthdayIcon },
  brushing: { name: "ブラッシング", icon: BrushingIcon },
  cleaning: { name: "掃除", icon: BroomIcon },
  expense: { name: "支出", icon: ExpenseIcon },
  feeding: { name: "ごはん", icon: FeedingIcon },
  hospital: { name: "通院", icon: HospitalIcon },
  medication: { name: "服薬", icon: MedicationIcon },
  memo: { name: "メモ", icon: MemoIcon },
  poop: { name: "うんち", icon: PoopIcon },
  shampoo: { name: "シャンプー", icon: ShampooIcon },
  streak: { name: "記録の続き", icon: CalendarFeedIcon },
  symptom: { name: "症状", icon: SymptomIcon },
  vomit: { name: "嘔吐", icon: VomitIcon },
  weight: { name: "体重", icon: WeightIcon },
} satisfies Record<string, ComponentProps<typeof HighlightCard>["records"][0]>;

/** グラフを、実際と同じくカードに載せて表示する（色をカードが決めるため）。`text` にはカードの文を渡す */
export function inHighlightCard(
  text: string,
  ...records: (keyof typeof RECORDS)[]
): Decorator {
  return (Story) => (
    <div style={{ maxWidth: 376 }}>
      <HighlightCard
        records={records.map((name) => RECORDS[name])}
        text={text}
        href="#records"
      >
        <Story />
      </HighlightCard>
    </div>
  );
}

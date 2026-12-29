import {
  BroomIcon,
  BrushingIcon,
  ExpenseIcon,
  FeedingIcon,
  HospitalIcon,
  MedicationIcon,
  MemoIcon,
  PoopIcon,
  type RecordIconProps,
  ShampooIcon,
  SymptomIcon,
  VomitIcon,
  WaterIcon,
  WeightIcon,
} from "@canshi/shared/ui/RecordIcons";
import type { ComponentType } from "react";
import styles from "./RecordTypes.module.css";
import { Section } from "./Section";

type RecordType = {
  title: string;
  description: string;
  icon: ComponentType<RecordIconProps>;
};

/**
 * 記録の種類。アプリのヘルプ（リポジトリルートの src/presentation/help/recordHelps.ts）と同じ 13 種類を、
 * 同じ並びで載せる。記録の種類を足したり変えたりしたときは、ここも合わせる
 */
const RECORD_TYPES: RecordType[] = [
  {
    title: "ごはん",
    description: "あげた量と残した量から、食べた量とカロリーを計算します。",
    icon: FeedingIcon,
  },
  {
    title: "うんち",
    description: "状態・量・色を、写真といっしょに残せます。",
    icon: PoopIcon,
  },
  {
    title: "体重",
    description: "体重と、イラストで選べる体型（BCS）を記録します。",
    icon: WeightIcon,
  },
  {
    title: "嘔吐",
    description: "吐いたものの量・色を、写真といっしょに残せます。",
    icon: VomitIcon,
  },
  {
    title: "水",
    description: "お水の量を記録して、飲んだ量を確認します。",
    icon: WaterIcon,
  },
  {
    title: "シャンプー",
    description: "シャンプーをした日を記録します。",
    icon: ShampooIcon,
  },
  {
    title: "ブラッシング",
    description: "ブラッシングの時間と抜け毛の量を記録します。",
    icon: BrushingIcon,
  },
  {
    title: "掃除",
    description: "トイレや食器などの掃除を、対象ごとに記録します。",
    icon: BroomIcon,
  },
  {
    title: "症状",
    description: "気になる症状と、その経過を写真や動画で残せます。",
    icon: SymptomIcon,
  },
  {
    title: "服薬",
    description: "お薬の予定を登録し、飲ませた記録をつけます。",
    icon: MedicationIcon,
  },
  {
    title: "通院",
    description: "動物病院での診察の内容と病院代を記録します。",
    icon: HospitalIcon,
  },
  {
    title: "支出",
    description: "ごはん代や病院代など、ねこにかかったお金を記録します。",
    icon: ExpenseIcon,
  },
  {
    title: "メモ",
    description: "ほかの記録に当てはまらないことを、自由にメモします。",
    icon: MemoIcon,
  },
];

/** 記録できることの一覧 */
export function RecordTypes() {
  return (
    <Section
      id="records"
      title="毎日のお世話を、まとめて記録"
      lead={`ごはんや体重から、通院・お薬・支出まで、${RECORD_TYPES.length} 種類の記録をつけられます。`}
    >
      <ul className={styles.list}>
        {RECORD_TYPES.map(({ title, description, icon: Icon }) => (
          <li key={title} className={styles.item}>
            <Icon size={40} aria-hidden="true" className={styles.icon} />
            <h3 className={styles.title}>{title}</h3>
            <p className={styles.description}>{description}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

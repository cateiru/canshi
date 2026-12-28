import {
  AddToHomeScreenIcon,
  AiConnectionIcon,
  ApiTokenIcon,
  AppearanceSettingsIcon,
  CalendarFeedIcon,
  FoodProductIcon,
  MemorialIcon,
  RecordExportIcon,
  type RecordIconProps,
} from "@canshi/shared/ui/RecordIcons";
import type { ComponentType } from "react";
import { appUrl } from "../site";
import styles from "./FeatureCards.module.css";
import { Section } from "./Section";

type FeatureCard = {
  title: string;
  description: string;
  icon: ComponentType<RecordIconProps>;
  /** くわしい使い方（アプリのヘルプ）のパス */
  helpPath: `/help/${string}`;
};

const CONNECTIONS: FeatureCard[] = [
  {
    title: "AI とつなぐ",
    description:
      "ChatGPT などの AI のアプリと接続すると、話しかけるだけで、ねこの記録を確かめたり記録したりできます。",
    icon: AiConnectionIcon,
    helpPath: "/help/ai-connections",
  },
  {
    title: "カレンダーに表示",
    description:
      "Google カレンダーなどに、掃除・通院・服薬の予定と、ねこの誕生日を表示できます。",
    icon: CalendarFeedIcon,
    helpPath: "/help/calendar",
  },
  {
    title: "記録を書き出す",
    description:
      "家の記録を CSV ファイルに書き出して、まとめてダウンロードできます。",
    icon: RecordExportIcon,
    helpPath: "/help/record-exports",
  },
  {
    title: "API で読み書き",
    description:
      "自分で作ったプログラムなどから、トークンでねこの記録を読んだり追加したりできます。",
    icon: ApiTokenIcon,
    helpPath: "/help/api",
  },
];

const CONVENIENCES: FeatureCard[] = [
  {
    title: "ホーム画面に追加",
    description:
      "スマートフォンのホーム画面に追加すると、アプリのように開けます。インストールは不要です。",
    icon: AddToHomeScreenIcon,
    helpPath: "/help/add-to-home-screen",
  },
  {
    title: "見やすく変えられる",
    description:
      "画面の明るさ（ダークテーマ）やアクセントカラー、文字の大きさ、枠線・文字の見やすさを選べます。",
    icon: AppearanceSettingsIcon,
    helpPath: "/help/appearance",
  },
  {
    title: "ごはん商品から選べる",
    description:
      "よく使うごはんは、CANSHI に登録されている商品から選んで、カロリーや内容量を入れる手間を省けます。",
    icon: FoodProductIcon,
    helpPath: "/help/household-food",
  },
  {
    title: "メモリー",
    description:
      "旅立ったねこはメモリーへ移すと、記録の追加やお知らせが止まり、これまでの記録を思い出として見返せます。",
    icon: MemorialIcon,
    helpPath: "/help/add-cat",
  },
];

type FeatureCardsProps = {
  id: string;
  title: string;
  lead: string;
  items: FeatureCard[];
  tinted?: boolean;
};

function FeatureCards({ id, title, lead, items, tinted }: FeatureCardsProps) {
  return (
    <Section id={id} title={title} lead={lead} tinted={tinted}>
      <ul className={styles.list}>
        {items.map(({ title, description, icon: Icon, helpPath }) => (
          <li key={title} className={styles.card}>
            <Icon size={40} aria-hidden="true" />
            <h3 className={styles.title}>{title}</h3>
            <p className={styles.description}>{description}</p>
            <a href={appUrl(helpPath)} className={styles.link}>
              くわしい使い方
              <span className={styles.visuallyHidden}>（{title}）</span>
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** ほかのアプリ・サービスとつながる機能 */
export function Connections() {
  return (
    <FeatureCards
      id="connections"
      title="ほかのアプリとつながる"
      lead="記録を CANSHI の中だけに閉じ込めず、ふだん使っているアプリからも使えます。"
      items={CONNECTIONS}
    />
  );
}

/** 毎日使いやすくする機能 */
export function Conveniences() {
  return (
    <FeatureCards
      id="conveniences"
      title="毎日使いやすく"
      lead="スマートフォンでも、すぐに開いて、見やすい画面で記録できます。"
      items={CONVENIENCES}
      tinted
    />
  );
}

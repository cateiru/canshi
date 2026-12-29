import {
  AccountSettingsIcon,
  AppearanceSettingsIcon,
  ExternalConnectionIcon,
  HelpIcon,
  HouseholdIcon,
  InquiryIcon,
  NotificationSettingsIcon,
  PrivacyIcon,
  ReleaseNotesIcon,
  TermsIcon,
} from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb, NavCard } from "@/components/ui";
import { PRIVACY_PATH, TERMS_PATH } from "@/presentation/legal/constants";
import { pageMeta } from "@/presentation/shared/pageMeta";
import styles from "./page.module.css";

export const meta = pageMeta({
  title: "設定",
});

const settings = [
  {
    href: "/settings/account",
    title: "アカウント設定",
    description:
      "あなたの名前とアイコンを設定し、ログイン中の端末の確認やログアウトをします。",
    icon: AccountSettingsIcon,
  },
  {
    href: "/settings/households",
    title: "家の設定",
    description:
      "所属している家の名前やメンバー、ごはん商品・プリセットを管理し、記録を出力します。",
    icon: HouseholdIcon,
  },
  {
    href: "/settings/notifications",
    title: "通知設定",
    description: "この端末での通知と、ねこごとのお知らせを設定します。",
    icon: NotificationSettingsIcon,
  },
  {
    href: "/settings/appearance",
    title: "見た目設定",
    description:
      "この端末でのテーマ（ライト・ダーク・システム）やコントラスト、文字サイズを設定します。",
    icon: AppearanceSettingsIcon,
  },
  {
    href: "/settings/external-connections",
    title: "外部接続",
    description:
      "ChatGPT などの AI のアプリとの接続、API を使うためのトークン、カレンダー連携を管理します。",
    icon: ExternalConnectionIcon,
  },
  {
    href: "/help",
    title: "ヘルプ",
    description: "はじめ方や記録のつけ方など、アプリの使い方を確認します。",
    icon: HelpIcon,
  },
  {
    href: "/contact",
    title: "お問い合わせ",
    description:
      "困っていることや不具合、ほしい機能を CANSHI に送り、返信を確認します。",
    icon: InquiryIcon,
  },
  {
    href: "/release-notes",
    title: "更新情報",
    description: "アプリの新機能や改善内容を確認します。",
    icon: ReleaseNotesIcon,
  },
  {
    href: TERMS_PATH,
    title: "利用規約",
    description: "CANSHI を利用するときの決まりを確認します。",
    icon: TermsIcon,
  },
  {
    href: PRIVACY_PATH,
    title: "プライバシーポリシー",
    description: "CANSHI での個人情報の取り扱いを確認します。",
    icon: PrivacyIcon,
  },
];

export default function SettingsPage() {
  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[{ label: "トップ", href: "/cats" }, { label: "設定" }]}
      />
      <h1>設定</h1>
      <p>
        アカウントや家、通知、見た目の設定、外部接続、アプリのヘルプ・お問い合わせと更新情報、利用規約・プライバシーポリシーを確認できます。
      </p>

      <nav aria-label="設定メニュー">
        <ul className={styles.list}>
          {settings.map(({ href, title, description, icon: Icon }) => (
            <li key={href}>
              <NavCard
                href={href}
                icon={Icon}
                title={title}
                titleAs="h2"
                description={description}
              />
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}

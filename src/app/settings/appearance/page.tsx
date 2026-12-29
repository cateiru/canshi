import { AppearanceSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { sanitizeCallbackUrl } from "@/domain/auth/callbackUrl";
import { AppearanceSettings } from "@/presentation/appearance/AppearanceSettings";
import { PublicPageBreadcrumb } from "@/presentation/auth/PublicPageBreadcrumb";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";
import { RecordPageHeading } from "@/presentation/shared/RecordPageHeading";
import styles from "./page.module.css";

export const meta = pageMeta({
  title: "見た目設定",
});

/**
 * 見た目設定。端末ごとの cookie に保存するだけなので、ログインしていなくても開ける
 * （`src/domain/auth/publicPaths.ts`）
 */
export default function AppearanceSettingsPage() {
  const { callbackUrl } = useSearchParamsRecord();

  return (
    <main className={styles.main}>
      <PublicPageBreadcrumb
        callbackUrl={sanitizeCallbackUrl(callbackUrl)}
        items={[{ label: "見た目設定" }]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={AppearanceSettingsIcon}>
          見た目設定
        </RecordPageHeading>
        <p className={styles.description}>
          この端末での画面の明るさやアクセントカラー、枠線・文字の見やすさ、文字の大きさを設定できます。
        </p>
      </header>

      <AppearanceSettings />
    </main>
  );
}

import { AppearanceSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { AppearanceSettings } from "@/features/appearance/presentation/AppearanceSettings";
import { sanitizeCallbackUrl } from "@/features/auth/domain/callbackUrl";
import { PublicPageBreadcrumb } from "@/features/auth/presentation/PublicPageBreadcrumb";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import styles from "./page.module.css";

export const meta = pageMeta({
  title: "見た目設定",
});

/**
 * 見た目設定。端末ごとの cookie に保存するだけなので、ログインしていなくても開ける
 * （`src/features/auth/domain/publicPaths.ts`）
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

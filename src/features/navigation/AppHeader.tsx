"use client";

import { SettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { IconButtonLink } from "@/components/ui";
import { isPublicPath } from "@/features/auth/domain/publicPaths";
import { useViewer } from "@/features/auth/presentation/ViewerProvider";
import { NotificationBadge } from "@/features/notifications/presentation/NotificationBadge";
import { useIsHydrated } from "@/features/shared/useIsHydrated";
import styles from "./AppHeader.module.css";
import { usePathname } from "./router";

/**
 * すべてのページの上に出すヘッダー。通知と設定へのリンクは、ログインしていないと開けないため、ログイン中だけ出す。
 * ログインの要るページでは、ログイン中のユーザーを読み終わるのを待たずに出し、未読の件数だけを後から重ねる。
 * HTML はどのページでも同じものを使うため、どのページを開いているかがわかる、ブラウザで動き出してから出す
 */
export function AppHeader({
  isScriptless = false,
}: {
  /** JavaScript を読み込まないページか。読み終わることがないため、読み込み中にせず、リンクも最初から出す */
  isScriptless?: boolean;
}) {
  const pathname = usePathname();
  const { viewer, isLoading } = useViewer();
  const isHydrated = useIsHydrated();

  return (
    <header
      className={styles.header}
      // 動き出すまでは、HTML と同じく読み込み中にする。違うと、React は属性を直さずに HTML のものを残す
      aria-busy={(isLoading || !isHydrated) && !isScriptless}
    >
      {viewer || isScriptless || (isHydrated && !isPublicPath(pathname)) ? (
        <>
          <NotificationBadge
            unreadCount={viewer?.unreadNotificationCount ?? 0}
            className={styles.iconLink}
          />
          <IconButtonLink
            href="/settings"
            icon={SettingsIcon}
            className={styles.iconLink}
            aria-label="設定"
            title="設定"
          />
        </>
      ) : null}
    </header>
  );
}

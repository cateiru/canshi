"use client";

import { SettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { usePathname } from "next/navigation";
import { IconButtonLink } from "@/components/ui";
import { isPublicPath } from "@/features/auth/domain/publicPaths";
import { useViewer } from "@/features/auth/presentation/ViewerProvider";
import { NotificationBadge } from "@/features/notifications/presentation/NotificationBadge";
import styles from "./AppHeader.module.css";

/**
 * すべてのページの上に出すヘッダー。通知と設定へのリンクは、ログインしていないと開けないため、ログイン中だけ出す。
 * ログインの要るページでは、ログイン中のユーザーを読み終わるのを待たずに出し、未読の件数だけを後から重ねる
 */
export function AppHeader() {
  const pathname = usePathname();
  const { viewer, isLoading } = useViewer();

  return (
    <header className={styles.header} aria-busy={isLoading}>
      {viewer || !isPublicPath(pathname) ? (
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

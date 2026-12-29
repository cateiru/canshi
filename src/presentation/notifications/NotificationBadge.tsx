import { NotificationSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { IconButtonLink } from "@/components/ui";
import styles from "./NotificationBadge.module.css";

type NotificationBadgeProps = {
  /** 未読の未対応の通知の件数。まだ読んでいなければ 0 */
  unreadCount: number;
  className?: string;
};

/** ヘッダーの通知アイコン。未読の未対応通知があれば件数バッジを重ねる */
export function NotificationBadge({
  unreadCount,
  className,
}: NotificationBadgeProps) {
  const label = unreadCount > 0 ? `通知、未読 ${unreadCount} 件` : "通知";

  return (
    <IconButtonLink
      href="/notifications"
      icon={NotificationSettingsIcon}
      className={className}
      aria-label={label}
      title={label}
    >
      {unreadCount > 0 ? (
        <span className={styles.badge} aria-hidden="true">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      ) : null}
    </IconButtonLink>
  );
}

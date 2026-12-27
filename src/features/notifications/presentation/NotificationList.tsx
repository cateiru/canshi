import { TbBellOff } from "react-icons/tb";
import {
  Badge,
  type BadgeColor,
  RecordCard,
  RecordEmptyState,
} from "@/components/ui";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { Link } from "@/features/navigation/Link";
import { NotificationActions } from "./NotificationActions";
import styles from "./NotificationList.module.css";
import type {
  NotificationCardFieldsFragment,
  NotificationStatus,
} from "./notifications.generated";

const RESOLVED_STATUS_BADGE: Partial<
  Record<NotificationStatus, { label: string; color: BadgeColor }>
> = {
  DONE: { label: "完了", color: "success" },
  DISMISSED: { label: "無視", color: "info" },
};

type NotificationListProps = {
  notifications: NotificationCardFieldsFragment[];
  /** `pending` は完了・延期・無視の操作を表示する。`resolved` は状態バッジのみ表示する */
  mode: "pending" | "resolved";
  emptyMessage: string;
  /** 操作した後に、一覧を読み直す（`useGraphqlQuery` の `reload`） */
  reload: () => Promise<void>;
};

export function NotificationList({
  notifications,
  mode,
  emptyMessage,
  reload,
}: NotificationListProps) {
  if (notifications.length === 0) {
    return <RecordEmptyState icon={TbBellOff}>{emptyMessage}</RecordEmptyState>;
  }

  return (
    <ul className={styles.list}>
      {notifications.map((notification) => {
        const badge =
          mode === "resolved"
            ? RESOLVED_STATUS_BADGE[notification.status]
            : undefined;
        return (
          <li key={notification.id}>
            <RecordCard>
              <div className={styles.header}>
                <Link href={notification.url} className={styles.title}>
                  {notification.title}
                </Link>
                {badge ? (
                  <Badge color={badge.color}>{badge.label}</Badge>
                ) : null}
              </div>
              <p className={styles.body}>{notification.body}</p>
              <p className={styles.dueAt}>
                <time dateTime={notification.dueDate}>
                  {notification.dueDate}
                </time>
              </p>
              {mode === "pending" ? (
                <NotificationActions
                  notificationId={notification.id}
                  kind={fromGraphqlEnum(notification.kind)}
                  url={notification.url}
                  reload={reload}
                />
              ) : null}
            </RecordCard>
          </li>
        );
      })}
    </ul>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { addToast, Button, ButtonLink } from "@/components/ui";
import type { NotificationKind } from "@/db/schema";
import { INQUIRY_REPLY_FORM_ID } from "@/features/inquiries/domain/inquiryNotification";
import { isCelebrationNotificationKind } from "../domain/celebration";
import {
  dismissNotificationAction,
  markCleaningNotificationDoneAction,
  markNotificationDoneAction,
  type NotificationActionResult,
  resolveSymptomNotificationAction,
  snoozeNotificationAction,
} from "./actions";
import styles from "./NotificationActions.module.css";

const SNOOZE_OPTIONS = [
  { label: "1日延期", days: 1 },
  { label: "3日延期", days: 3 },
  { label: "1週間延期", days: 7 },
];

const DAY_MS = 24 * 60 * 60 * 1000;

type NotificationActionsProps = {
  notificationId: string;
  kind: NotificationKind;
  /** 通知の URL。お問い合わせへの返信の「返信する」と、運営からのお知らせの「詳細を見る」で開く */
  url: string;
};

/**
 * 通知センター（`src/app/notifications/`）の各通知に対する、完了・延期・無視の操作。
 * Server Action の実行後、`router.refresh()` でサーバー側の一覧を取り直す。
 * 掃除の通知は「完了にする」の代わりに「掃除して完了にする」を表示し、
 * 完了と同時に掃除記録を追加する。症状の確認通知は「解消した」（症状記録を解消に更新して完了）と
 * 「まだ続いている」（症状記録はそのままで完了。1ヶ月後に再び確認する）を表示する。
 * お問い合わせへの返信の通知は「完了にする」と、
 * 会話のページの続きを送るフォームを開く「返信する」を表示する（続きを送ると通知は完了になる）。
 * 運営からのお知らせの通知も、用事ではないため延期・無視は出さず、「完了にする」と「詳細を見る」を表示する
 * （ほかの通知と同じく、主のボタンは対応済みにする操作にする）。
 * お祝いの通知（誕生日・節目）も延期・無視は出さず、「完了にする」の代わりに「おめでとう」
 * （操作は完了と同じ）だけを表示する
 */
export function NotificationActions({
  notificationId,
  kind,
  url,
}: NotificationActionsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function run(
    action: () => Promise<NotificationActionResult>,
    successMessage?: string,
  ) {
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        addToast({ title: result.error, color: "error" });
        return;
      }
      if (successMessage) {
        addToast({ title: successMessage, color: "success" });
      }
      router.refresh();
    });
  }

  if (isCelebrationNotificationKind(kind)) {
    return (
      <div className={styles.actions}>
        <Button
          variant="primary"
          isDisabled={isPending}
          onPress={() => run(() => markNotificationDoneAction(notificationId))}
        >
          おめでとう
        </Button>
      </div>
    );
  }

  if (kind === "inquiry_replied") {
    return (
      <div className={styles.actions}>
        <Button
          variant="primary"
          isDisabled={isPending}
          onPress={() => run(() => markNotificationDoneAction(notificationId))}
        >
          完了にする
        </Button>
        <ButtonLink
          href={`${url}#${INQUIRY_REPLY_FORM_ID}`}
          variant="secondary"
        >
          返信する
        </ButtonLink>
      </div>
    );
  }

  if (kind === "announcement") {
    return (
      <div className={styles.actions}>
        <Button
          variant="primary"
          isDisabled={isPending}
          onPress={() => run(() => markNotificationDoneAction(notificationId))}
        >
          完了にする
        </Button>
        <ButtonLink href={url} variant="secondary">
          詳細を見る
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className={styles.actions}>
      {kind === "cleaning_due" ? (
        <Button
          variant="primary"
          isDisabled={isPending}
          onPress={() =>
            run(
              () => markCleaningNotificationDoneAction(notificationId),
              "掃除記録を追加しました",
            )
          }
        >
          掃除して完了にする
        </Button>
      ) : kind === "symptom_ongoing" ? (
        <>
          <Button
            variant="primary"
            isDisabled={isPending}
            onPress={() =>
              run(
                () => resolveSymptomNotificationAction(notificationId),
                "症状を解消にしました",
              )
            }
          >
            解消した
          </Button>
          <Button
            variant="secondary"
            isDisabled={isPending}
            onPress={() =>
              run(() => markNotificationDoneAction(notificationId))
            }
          >
            まだ続いている
          </Button>
        </>
      ) : (
        <Button
          variant="primary"
          isDisabled={isPending}
          onPress={() => run(() => markNotificationDoneAction(notificationId))}
        >
          完了にする
        </Button>
      )}
      {SNOOZE_OPTIONS.map((option) => (
        <Button
          key={option.days}
          variant="secondary"
          isDisabled={isPending}
          onPress={() =>
            run(() =>
              snoozeNotificationAction(
                notificationId,
                new Date(Date.now() + option.days * DAY_MS),
              ),
            )
          }
        >
          {option.label}
        </Button>
      ))}
      <Button
        variant="secondary"
        isDisabled={isPending}
        onPress={() => run(() => dismissNotificationAction(notificationId))}
      >
        無視する
      </Button>
    </div>
  );
}

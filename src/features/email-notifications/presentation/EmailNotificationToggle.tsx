"use client";

import { useState } from "react";
import { addToast } from "@/components/ui";
import {
  formatScheduledTime,
  NotificationChannelToggle,
} from "@/features/notifications/presentation/NotificationChannelToggle";
import {
  requestTestEmailAction,
  setEmailNotificationEnabledAction,
} from "./actions";

function showError(message: string) {
  addToast({ title: message, color: "error" });
}

type Props = {
  /** ページを開いたときに、メールでも受け取っているか */
  defaultSelected: boolean;
};

/** お知らせをメールでも受け取るかのトグル。端末ごとではなく、ユーザーごとの設定 */
export function EmailNotificationToggle({ defaultSelected }: Props) {
  const [isSelected, setIsSelected] = useState(defaultSelected);
  const [isPending, setIsPending] = useState(false);
  const [isTestPending, setIsTestPending] = useState(false);

  async function handleChange(nextSelected: boolean) {
    setIsPending(true);
    try {
      const result = await setEmailNotificationEnabledAction(nextSelected);
      if (result.error) {
        showError(result.error);
        return;
      }
      setIsSelected(nextSelected);
    } catch {
      showError("メールでの通知の設定に失敗しました");
    } finally {
      setIsPending(false);
    }
  }

  async function handleTest() {
    setIsTestPending(true);
    try {
      const result = await requestTestEmailAction();
      if ("error" in result) {
        showError(result.error);
        return;
      }
      addToast({
        title: `テストメールを予約しました。${formatScheduledTime(result.scheduledAt)}ごろに届きます（数分遅れることがあります）。`,
        color: "success",
      });
    } catch {
      showError("テストメールの予約に失敗しました");
    } finally {
      setIsTestPending(false);
    }
  }

  return (
    <NotificationChannelToggle
      label="メールでも受け取る"
      isSelected={isSelected}
      isPending={isPending}
      onChange={handleChange}
      testLabel="テストメールを送る"
      isTestPending={isTestPending}
      onTest={handleTest}
    />
  );
}

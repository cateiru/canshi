"use client";

import { useState } from "react";
import { addToast } from "@/components/ui";
import {
  GraphqlRequestError,
  toToastMessage,
} from "@/features/graphql/presentation/client/request";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import {
  formatScheduledTime,
  NotificationChannelToggle,
} from "@/features/notifications/presentation/NotificationChannelToggle";
import { RequestTestEmailDocument } from "./emailNotifications.generated";

type Props = {
  /** メールでも受け取っているか */
  isEnabled: boolean;
  /** 受け取るかを変える。`isEnabled` が新しい値になるまで待つ。失敗したことは、この中で知らせる */
  onChange: (isEnabled: boolean) => Promise<unknown>;
};

/** お知らせをメールでも受け取るかのトグル。端末ごとではなく、ユーザーごとの設定 */
export function EmailNotificationToggle({ isEnabled, onChange }: Props) {
  const requestTestEmail = useGraphqlMutation(RequestTestEmailDocument);
  const [isPending, setIsPending] = useState(false);
  const [isTestPending, setIsTestPending] = useState(false);

  async function handleChange(nextSelected: boolean) {
    setIsPending(true);
    try {
      await onChange(nextSelected);
    } finally {
      setIsPending(false);
    }
  }

  async function handleTest() {
    setIsTestPending(true);
    try {
      const { scheduledAt } = (await requestTestEmail({})).requestTestEmail;
      addToast({
        title: `テストメールを予約しました。${formatScheduledTime(scheduledAt)}ごろに届きます（数分遅れることがあります）。`,
        color: "success",
      });
    } catch (error) {
      if (!(error instanceof GraphqlRequestError)) {
        throw error;
      }
      addToast({ title: toToastMessage(error), color: "error" });
    } finally {
      setIsTestPending(false);
    }
  }

  return (
    <NotificationChannelToggle
      label="メールでも受け取る"
      isSelected={isEnabled}
      isPending={isPending}
      onChange={handleChange}
      testLabel="テストメールを送る"
      isTestPending={isTestPending}
      onTest={handleTest}
    />
  );
}

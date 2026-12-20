"use client";

import { TbSend } from "react-icons/tb";
import { Button, Checkbox } from "@/components/ui";
import { getLocalNowParts } from "@/features/shared/datetime";
import styles from "./NotificationChannelToggle.module.css";

type Props = {
  /** 「この端末で通知を受け取る」など */
  label: string;
  isSelected: boolean;
  /** 受け取り方を変えている途中か */
  isPending: boolean;
  onChange: (isSelected: boolean) => void;
  /** 「テスト通知を送る」など。受け取っているときだけ出す */
  testLabel: string;
  /** テストを予約している途中か */
  isTestPending: boolean;
  onTest: () => void;
};

/** お知らせの受け取り方（この端末・メール）を切り替えるトグルと、届くかを確かめるボタン */
export function NotificationChannelToggle({
  label,
  isSelected,
  isPending,
  onChange,
  testLabel,
  isTestPending,
  onTest,
}: Props) {
  return (
    <div className={styles.card} data-selected={isSelected || undefined}>
      <Checkbox
        className={styles.toggle}
        isSelected={isSelected}
        isDisabled={isPending}
        onChange={onChange}
      >
        <span className={styles.label}>{label}</span>
        <span className={styles.state} aria-hidden="true">
          {isPending ? "変更中…" : isSelected ? "オン" : "オフ"}
        </span>
      </Checkbox>
      {isSelected ? (
        <Button
          variant="ghost"
          className={styles.test}
          leftIcon={TbSend}
          isDisabled={isPending || isTestPending}
          onPress={onTest}
        >
          {isTestPending ? "予約しています…" : testLabel}
        </Button>
      ) : null}
    </div>
  );
}

/** テストの届く予定の時刻（ISO 8601）を、この端末の時計での HH:MM にする */
export function formatScheduledTime(scheduledAt: string): string {
  return getLocalNowParts(new Date(scheduledAt)).time;
}

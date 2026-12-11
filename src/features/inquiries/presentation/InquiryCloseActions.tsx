"use client";

import { useState, useTransition } from "react";
import { TbCircleCheck, TbCircleX } from "react-icons/tb";
import { addToast, Button, Modal } from "@/components/ui";
import {
  INQUIRY_CLOSED_STATUSES,
  type InquiryClosedStatus,
} from "../domain/inquiry";
import {
  INQUIRY_CLOSE_ACTION_LABEL,
  INQUIRY_CLOSED_LABEL,
} from "../domain/labels";
import type { CloseInquiryActionResult } from "./actions";
import styles from "./InquiryCloseActions.module.css";

type InquiryCloseActionsProps = {
  action: (status: InquiryClosedStatus) => Promise<CloseInquiryActionResult>;
};

const CONFIRM: Record<InquiryClosedStatus, { title: string; body: string }> = {
  resolved: {
    title: "解決済みにしますか？",
    body: "解決済みにすると、続きを送れなくなり、CANSHI からの返信も届かなくなります。元には戻せません。",
  },
  closed: {
    title: "クローズしますか？",
    body: "クローズすると、続きを送れなくなり、CANSHI からの返信も届かなくなります。元には戻せません。",
  },
};

/**
 * お問い合わせを解決済み・クローズにして終えるボタン。終えると戻せないため、確認ダイアログを挟む
 */
export function InquiryCloseActions({ action }: InquiryCloseActionsProps) {
  const [dialog, setDialog] = useState<InquiryClosedStatus | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleClose = (status: InquiryClosedStatus) => {
    startTransition(async () => {
      const result = await action(status);
      setDialog(null);
      if (result.error != null) {
        addToast({ title: result.error, color: "error" });
        return;
      }
      addToast({ title: INQUIRY_CLOSED_LABEL[status], color: "success" });
    });
  };

  return (
    <>
      <div className={styles.actions}>
        <Button
          leftIcon={TbCircleCheck}
          aria-haspopup="dialog"
          onPress={() => setDialog("resolved")}
        >
          {INQUIRY_CLOSE_ACTION_LABEL.resolved}
        </Button>
        <Button
          leftIcon={TbCircleX}
          aria-haspopup="dialog"
          onPress={() => setDialog("closed")}
        >
          {INQUIRY_CLOSE_ACTION_LABEL.closed}
        </Button>
      </div>

      {INQUIRY_CLOSED_STATUSES.map((status) => (
        <Modal
          key={status}
          open={dialog === status}
          title={CONFIRM[status].title}
          onClose={() => setDialog(null)}
        >
          <p>{CONFIRM[status].body}</p>
          <div className={styles.dialogActions}>
            <Button
              variant="primary"
              isDisabled={isPending}
              onPress={() => handleClose(status)}
            >
              {isPending ? "処理中..." : INQUIRY_CLOSE_ACTION_LABEL[status]}
            </Button>
            <Button variant="secondary" onPress={() => setDialog(null)}>
              キャンセル
            </Button>
          </div>
        </Modal>
      ))}
    </>
  );
}

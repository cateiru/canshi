"use client";

import { useState, useTransition } from "react";
import { TbTrash } from "react-icons/tb";
import { Button, IconButton, Modal } from "@/components/ui";
import type { SubmitRedirect } from "@/features/navigation/types";
import { useNavigateAfterSubmit } from "@/features/navigation/useNavigateAfterSubmit";
import styles from "./DeleteRecordButton.module.css";

type DeleteRecordButtonProps = {
  /**
   * 削除する処理。一覧では、削除できたかどうかを返す（`useGraphqlDelete`）。編集画面などで削除した後に別の画面へ移るなら、
   * 移る先を返す（`useGraphqlDeleteAndLeave`）。失敗したことは、返す前に知らせておく
   */
  action: () => Promise<boolean | SubmitRedirect>;
  title: string;
  description: string;
  iconOnly?: boolean;
};

export function DeleteRecordButton({
  action,
  title,
  description,
  iconOnly = false,
}: DeleteRecordButtonProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  // 削除後の画面遷移が終わるまでは削除中として扱い、二重送信を防ぐ
  const [isNavigating, setIsNavigating] = useState(false);
  const navigateAfterSubmit = useNavigateAfterSubmit();
  const isBusy = isPending || isNavigating;
  const handleDelete = () => {
    startTransition(async () => {
      const result = await action();
      if (typeof result === "object" && result.redirectTo) {
        setIsNavigating(true);
        navigateAfterSubmit(result.redirectTo);
      }
    });
  };

  return (
    <>
      {iconOnly ? (
        <IconButton
          icon={TbTrash}
          aria-label="削除する"
          title="削除する"
          aria-haspopup="dialog"
          onPress={() => setOpen(true)}
        />
      ) : (
        <Button
          variant="danger"
          aria-haspopup="dialog"
          onPress={() => setOpen(true)}
        >
          削除する
        </Button>
      )}
      <Modal open={open} title={title} onClose={() => setOpen(false)}>
        <p>{description}</p>
        <div className={styles.actions}>
          <Button variant="danger" isDisabled={isBusy} onPress={handleDelete}>
            {isBusy ? "削除中..." : "削除する"}
          </Button>
          <Button variant="secondary" onPress={() => setOpen(false)}>
            キャンセル
          </Button>
        </div>
      </Modal>
    </>
  );
}

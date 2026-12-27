"use client";

import { type ReactNode, useState, useTransition } from "react";
import { TbTrash } from "react-icons/tb";
import {
  addToast,
  Button,
  type ButtonVariant,
  IconButton,
  Modal,
} from "@/components/ui";
import { useRouter } from "@/features/navigation/router";
import type { SubmitRedirect } from "@/features/navigation/types";
import styles from "./HouseholdMemberActionButton.module.css";

type HouseholdMemberActionButtonProps = {
  /** ボタンと確認ダイアログの実行ボタンに表示する文言（「家から外す」など） */
  label: string;
  /** 確認ダイアログの見出し */
  title: string;
  /** 確認ダイアログの本文 */
  description: ReactNode;
  /** 確認ダイアログの実行ボタンの見た目。取り消せない操作は danger にする */
  variant?: ButtonVariant;
  successMessage: string;
  /**
   * 実行する操作。できたかどうかを返す（`useGraphqlAction`・`useGraphqlDelete`）。失敗したことは、返す前に知らせておく。
   * できた後に別の画面へ移るなら、移る先を返す
   */
  action: () => Promise<boolean | Required<SubmitRedirect>>;
  /** 削除操作のボタンをアイコンのみで表示する */
  iconOnly?: boolean;
  /** アイコンのみのボタンに付ける、対象を含めた操作名 */
  iconLabel?: string;
};

/**
 * 家のメンバーに対する操作（外す・オーナーを移譲する・家から抜ける）のボタン。
 * 確認ダイアログを挟んでから実行する
 */
export function HouseholdMemberActionButton({
  label,
  title,
  description,
  variant = "primary",
  successMessage,
  action,
  iconOnly = false,
  iconLabel = label,
}: HouseholdMemberActionButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleConfirm = () => {
    startTransition(async () => {
      const result = await action();
      setOpen(false);
      if (!result) {
        return;
      }
      addToast({ title: successMessage, color: "success" });
      if (result !== true) {
        router.replace(result.redirectTo);
      }
    });
  };

  return (
    <>
      {iconOnly ? (
        <IconButton
          icon={TbTrash}
          aria-label={iconLabel}
          title={iconLabel}
          aria-haspopup="dialog"
          onPress={() => setOpen(true)}
        />
      ) : (
        <Button aria-haspopup="dialog" onPress={() => setOpen(true)}>
          {label}
        </Button>
      )}
      <Modal open={open} title={title} onClose={() => setOpen(false)}>
        <p>{description}</p>
        <div className={styles.actions}>
          <Button
            variant={variant}
            isDisabled={isPending}
            onPress={handleConfirm}
          >
            {isPending ? "処理中..." : label}
          </Button>
          <Button variant="secondary" onPress={() => setOpen(false)}>
            キャンセル
          </Button>
        </div>
      </Modal>
    </>
  );
}

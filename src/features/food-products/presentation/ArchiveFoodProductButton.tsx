"use client";

import { useState, useTransition } from "react";
import { TbArchive } from "react-icons/tb";
import { addToast, Button, IconButton, Modal } from "@/components/ui";
import styles from "./ArchiveFoodProductButton.module.css";

type ArchiveFoodProductButtonProps = {
  /** 商品を保管庫に移す（`useGraphqlAction`）。移せたら true */
  onArchive: () => Promise<boolean>;
  foodProductName: string;
  /**
   * 商品がプリセットに使われていて保管庫に移せないときの理由。
   * 渡すと、確認ダイアログで移動の代わりに理由だけを表示する
   */
  inPresetMessage?: string;
};

/** 商品を保管庫に移すボタン。どうなるかを確認ダイアログで説明してから移す */
export function ArchiveFoodProductButton({
  onArchive,
  foodProductName,
  inPresetMessage,
}: ArchiveFoodProductButtonProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleArchive = () => {
    startTransition(async () => {
      const isArchived = await onArchive();
      setOpen(false);
      if (isArchived) {
        addToast({
          title: `「${foodProductName}」を保管庫に移動しました`,
          color: "success",
        });
      }
    });
  };

  return (
    <>
      <IconButton
        icon={TbArchive}
        aria-label="保管庫に移動する"
        title="保管庫に移動する"
        aria-haspopup="dialog"
        onPress={() => setOpen(true)}
      />
      <Modal open={open} title="保管庫に移動" onClose={() => setOpen(false)}>
        {inPresetMessage ? (
          <p>
            {inPresetMessage}
            。先にプリセットを編集して別の商品に変えるか、プリセットを削除してください。
          </p>
        ) : (
          <>
            <p>
              「{foodProductName}
              」を保管庫に移動しますか？一覧や、ごはんを記録するときの選択肢に表示されなくなります。これまでの記録は変わりません。
            </p>
            <p className={styles.note}>
              保管庫にあるあいだは編集・削除できません。保管庫からいつでも戻せます。
            </p>
            <div className={styles.actions}>
              <Button
                variant="primary"
                isDisabled={isPending}
                onPress={handleArchive}
              >
                {isPending ? "移動中..." : "移動する"}
              </Button>
              <Button variant="secondary" onPress={() => setOpen(false)}>
                キャンセル
              </Button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}

"use client";

import { useState, useTransition } from "react";
import { addToast, Button, Modal } from "@/components/ui";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { RevokeAiConnectionDocument } from "./aiConnections.generated";
import styles from "./RevokeMcpConnectionButton.module.css";

type RevokeMcpConnectionButtonProps = {
  connectionId: string;
  /** 確認ダイアログに表示するアプリの名前 */
  clientName: string;
  /** 確認ダイアログに表示する接続日時。同じ名前のアプリが並んだときに見分けるため */
  connectedAt: string;
  /** 接続の一覧を読み直す */
  reload: () => Promise<void>;
};

/**
 * AI との接続の一覧で、指定した接続を解除するボタン。確認ダイアログを挟んでから実行する
 */
export function RevokeMcpConnectionButton({
  connectionId,
  clientName,
  connectedAt,
  reload,
}: RevokeMcpConnectionButtonProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const revokeConnection = useGraphqlAction(RevokeAiConnectionDocument, reload);

  const handleConfirm = () => {
    startTransition(async () => {
      const isRevoked = await revokeConnection({ id: connectionId });
      setOpen(false);
      if (isRevoked) {
        addToast({
          title: `「${clientName}」との接続を解除しました`,
          color: "success",
        });
      }
    });
  };

  return (
    <>
      <Button aria-haspopup="dialog" onPress={() => setOpen(true)}>
        解除
      </Button>
      <Modal
        open={open}
        title="接続を解除しますか？"
        onClose={() => setOpen(false)}
      >
        <p>
          {connectedAt} に接続した「{clientName}
          」との接続を解除します。解除すると、このアプリからはねこのプロフィールや記録の読み取り・書き込みができなくなります。もう一度使うには、アプリから接続し直してください。
        </p>
        <div className={styles.actions}>
          <Button
            variant="danger"
            isDisabled={isPending}
            onPress={handleConfirm}
          >
            {isPending ? "処理中..." : "解除"}
          </Button>
          <Button variant="secondary" onPress={() => setOpen(false)}>
            キャンセル
          </Button>
        </div>
      </Modal>
    </>
  );
}

"use client";

import { useState } from "react";
import { Button, Modal } from "@/components/ui";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { LogoutAllDevicesDocument } from "./account.generated";
import styles from "./LogoutAllDevicesButton.module.css";
import { useLogout } from "./useLogout";

/**
 * 「すべての端末からログアウト」のボタン。この端末を含むすべての端末のセッションを
 * 削除するため、確認ダイアログを挟んでから実行する
 */
export function LogoutAllDevicesButton() {
  const [open, setOpen] = useState(false);
  const logout = useGraphqlMutation(LogoutAllDevicesDocument);
  const { isPending, handleSubmit } = useLogout(
    async () => (await logout({})).logoutAllDevices,
  );

  return (
    <>
      <Button
        variant="danger"
        aria-haspopup="dialog"
        onPress={() => setOpen(true)}
      >
        すべての端末からログアウト
      </Button>
      <Modal
        open={open}
        title="すべての端末からログアウトしますか？"
        onClose={() => setOpen(false)}
      >
        <p>
          この端末を含め、ログインしているすべての端末（スマートフォン・パソコンなど）からログアウトします。続けて使うには、それぞれの端末でもう一度ログインしてください。
        </p>
        <form onSubmit={handleSubmit} className={styles.actions}>
          <Button type="submit" variant="danger" isDisabled={isPending}>
            {isPending ? "処理中..." : "すべての端末からログアウト"}
          </Button>
          <Button variant="secondary" onPress={() => setOpen(false)}>
            キャンセル
          </Button>
        </form>
      </Modal>
    </>
  );
}

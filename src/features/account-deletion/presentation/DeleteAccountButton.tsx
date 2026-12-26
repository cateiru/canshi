"use client";

import { useState } from "react";
import { addToast, Button, Modal } from "@/components/ui";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import styles from "./DeleteAccountButton.module.css";
import type { HouseholdPlan } from "./DeleteAccountPage";
import { DeleteAccountDocument } from "./deleteAccount.generated";

type ConfirmedHousehold = HouseholdPlan & {
  /** 選んだ次のオーナー。引き継ぐ家だけが持つ */
  successor: { userId: string; name: string } | undefined;
};

type DeleteAccountButtonProps = {
  /** 画面に出している内容の版 */
  version: string;
  households: ConfirmedHousehold[];
  /** 画面に出している内容を読み直す */
  reload: () => Promise<void>;
};

/** アカウントを削除するボタン。家ごとに何が起きるかを、もう一度まとめて確かめてもらう */
export function DeleteAccountButton({
  version,
  households,
  reload,
}: DeleteAccountButtonProps) {
  const [open, setOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteAccount = useGraphqlMutation(DeleteAccountDocument);

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const { redirectTo } = (
        await deleteAccount({
          input: {
            version,
            successors: households.flatMap(({ household, successor }) =>
              successor
                ? [{ householdId: household.id, userId: successor.userId }]
                : [],
            ),
          },
        })
      ).deleteAccount;
      // 読んだデータを残さないよう、ページごと移る。移り終わるまでは削除中のままにする
      window.location.assign(redirectTo);
    } catch (error) {
      if (!(error instanceof GraphqlRequestError)) {
        throw error;
      }
      // 確かめた後に家やねこが変わったときは、新しい内容を見てもらってから、もう一度押してもらう
      await reload();
      setOpen(false);
      setIsDeleting(false);
      addToast({ title: error.message, color: "error" });
    }
  };

  return (
    <>
      <Button
        variant="danger"
        aria-haspopup="dialog"
        onPress={() => setOpen(true)}
      >
        アカウントを削除
      </Button>
      <Modal
        open={open}
        title="アカウントを削除しますか？"
        onClose={() => setOpen(false)}
        isDismissable={!isDeleting}
      >
        {households.length > 0 ? (
          <ul className={styles.households}>
            {households.map((plan) => (
              <li key={plan.household.id}>
                {`${plan.household.name}：${describe(plan)}`}
              </li>
            ))}
          </ul>
        ) : null}
        <p>
          ログイン中のすべての端末からログアウトし、この操作は取り消せません。
        </p>
        <div className={styles.actions}>
          <Button
            variant="danger"
            isDisabled={isDeleting}
            onPress={handleDelete}
          >
            {isDeleting ? "削除中..." : "削除する"}
          </Button>
          <Button
            variant="secondary"
            isDisabled={isDeleting}
            onPress={() => setOpen(false)}
          >
            キャンセル
          </Button>
        </div>
      </Modal>
    </>
  );
}

function describe({
  action,
  household,
  successor,
}: ConfirmedHousehold): string {
  switch (action) {
    case "DELETE":
      return household.cats.length > 0
        ? `ねこ ${household.cats.length} 匹と、記録・写真も削除`
        : "ごはん商品や支出の記録も削除";
    case "TRANSFER":
      return `「${successor?.name}」がオーナーになる`;
    case "LEAVE":
      return "メンバーから外れる";
  }
}

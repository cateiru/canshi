"use client";

import { useState, useTransition } from "react";
import { addToast, Button, FormField, Modal } from "@/components/ui";
import {
  GraphqlRequestError,
  toToastMessage,
} from "@/features/graphql/presentation/client/request";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { formatDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import styles from "./HouseholdInvitationIssueButton.module.css";
import { CreateHouseholdInvitationDocument } from "./households.generated";

type HouseholdInvitationIssueButtonProps = {
  householdId: string;
  householdName: string;
};

type IssuedInvitation = { url: string; expiresAt: Date };

/**
 * 家への招待 URL を発行するボタン。発行した URL はダイアログに表示し、コピー・共有できる。
 * DB にはトークンのハッシュしか残らないため、ダイアログを閉じると URL は表示し直せない
 */
export function HouseholdInvitationIssueButton({
  householdId,
  householdName,
}: HouseholdInvitationIssueButtonProps) {
  const createInvitation = useGraphqlMutation(
    CreateHouseholdInvitationDocument,
  );
  const [issued, setIssued] = useState<IssuedInvitation | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleIssue = () => {
    startTransition(async () => {
      try {
        const { createHouseholdInvitation: invitation } =
          await createInvitation({ householdId });
        setIssued({
          url: new URL(invitation.path, window.location.origin).toString(),
          expiresAt: new Date(invitation.expiresAt),
        });
      } catch (error) {
        if (!(error instanceof GraphqlRequestError)) {
          throw error;
        }
        addToast({ title: toToastMessage(error), color: "error" });
      }
    });
  };

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      addToast({ title: "招待 URL をコピーしました", color: "success" });
    } catch {
      addToast({
        title: "コピーできませんでした。URL を選択してコピーしてください",
        color: "error",
      });
    }
  };

  const handleShare = async (url: string) => {
    try {
      await navigator.share({
        title: `「${householdName}」への招待`,
        text: `CANSHI の「${householdName}」に招待されています。`,
        url,
      });
    } catch {
      // 共有シートを閉じただけのときも reject されるため、何もしない
    }
  };

  return (
    <>
      <Button variant="primary" isDisabled={isPending} onPress={handleIssue}>
        {isPending ? "発行中..." : "招待 URL を発行する"}
      </Button>
      <Modal
        open={issued !== null}
        title="招待 URL"
        onClose={() => setIssued(null)}
      >
        {issued ? (
          <div className={styles.body}>
            <p>
              この URL を家族に送ってください。URL を開いた 1 人だけが「
              {householdName}」に参加できます。
            </p>
            <FormField
              label="招待 URL"
              value={issued.url}
              isReadOnly
              description={`有効期限: ${formatDateTimeUtc(getNaiveUtcNow(issued.expiresAt))}`}
              onFocus={(event) => event.target.select()}
            />
            <p className={styles.warning}>
              この画面を閉じると、URL
              は表示し直せません。わからなくなったときは、招待を無効化して発行し直してください。
            </p>
            <div className={styles.actions}>
              <Button variant="primary" onPress={() => handleCopy(issued.url)}>
                コピーする
              </Button>
              {/* ダイアログの中身は発行後にブラウザでだけ描画するため、navigator を直接参照できる */}
              {"share" in navigator ? (
                <Button onPress={() => handleShare(issued.url)}>
                  共有する
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

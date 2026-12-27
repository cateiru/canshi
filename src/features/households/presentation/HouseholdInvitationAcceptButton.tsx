"use client";

import { useTransition } from "react";
import { addToast, Button } from "@/components/ui";
import {
  GraphqlRequestError,
  toToastMessage,
} from "@/features/graphql/presentation/client/request";
import { useRouter } from "@/features/navigation/router";

type HouseholdInvitationAcceptButtonProps = {
  householdName: string;
  /** 参加する。できなければ `GraphqlRequestError` を投げる */
  onAccept: () => Promise<void>;
  /** 参加できなかったときに、招待が今も使えるかを読み直す */
  onFailed: () => Promise<void>;
};

/**
 * 招待された家に参加するボタン。参加したら招待のページを履歴に残さず猫一覧へ移る
 * （戻るで使用済みの招待のページを開き直さないように）
 */
export function HouseholdInvitationAcceptButton({
  householdName,
  onAccept,
  onFailed,
}: HouseholdInvitationAcceptButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleAccept = () => {
    startTransition(async () => {
      try {
        await onAccept();
      } catch (error) {
        if (!(error instanceof GraphqlRequestError)) {
          throw error;
        }
        addToast({ title: toToastMessage(error), color: "error" });
        await onFailed();
        return;
      }
      addToast({
        title: `「${householdName}」に参加しました`,
        color: "success",
      });
      router.replace("/cats");
    });
  };

  return (
    <Button variant="primary" isDisabled={isPending} onPress={handleAccept}>
      {isPending ? "参加しています..." : "参加する"}
    </Button>
  );
}

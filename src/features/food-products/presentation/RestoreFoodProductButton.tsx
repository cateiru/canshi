"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { TbArchiveOff } from "react-icons/tb";
import { addToast, Button } from "@/components/ui";
import type { ArchiveFoodProductActionResult } from "./actions";
import styles from "./RestoreFoodProductButton.module.css";

type RestoreFoodProductButtonProps = {
  action: () => Promise<ArchiveFoodProductActionResult>;
  foodProductName: string;
  /** ボタンの文言。保管庫のページの外に置くときは、どこから戻すのかがわかる文言にする */
  label?: string;
};

/** 商品を保管庫から戻すボタン。もう一度移し直せるため、確認せずに戻す */
export function RestoreFoodProductButton({
  action,
  foodProductName,
  label = "戻す",
}: RestoreFoodProductButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleRestore = () => {
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        addToast({ title: result.error, color: "error" });
      } else {
        addToast({
          title: `「${foodProductName}」を保管庫から戻しました`,
          color: "success",
        });
      }
      router.refresh();
    });
  };

  return (
    <Button
      variant="secondary"
      className={styles.restore}
      leftIcon={TbArchiveOff}
      isDisabled={isPending}
      aria-label={`「${foodProductName}」を保管庫から戻す`}
      onPress={handleRestore}
    >
      {isPending ? "戻しています..." : label}
    </Button>
  );
}

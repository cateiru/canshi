"use client";

import { useTransition } from "react";
import { TbArchiveOff } from "react-icons/tb";
import { addToast, Button } from "@/components/ui";
import styles from "./RestoreFoodProductButton.module.css";

type RestoreFoodProductButtonProps = {
  /** 商品を保管庫から戻す（`useGraphqlAction`）。戻せたら true */
  onRestore: () => Promise<boolean>;
  foodProductName: string;
  /** ボタンの文言。保管庫のページの外に置くときは、どこから戻すのかがわかる文言にする */
  label?: string;
};

/** 商品を保管庫から戻すボタン。もう一度移し直せるため、確認せずに戻す */
export function RestoreFoodProductButton({
  onRestore,
  foodProductName,
  label = "戻す",
}: RestoreFoodProductButtonProps) {
  const [isPending, startTransition] = useTransition();

  const handleRestore = () => {
    startTransition(async () => {
      if (await onRestore()) {
        addToast({
          title: `「${foodProductName}」を保管庫から戻しました`,
          color: "success",
        });
      }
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

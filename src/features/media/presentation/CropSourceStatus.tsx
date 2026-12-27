"use client";

import { Button } from "@/components/ui";
import styles from "./CropSourceStatus.module.css";
import type { CropSource } from "./useCropSource";

/** 切り抜きのモーダルで、画像を用意している間と、用意できなかったときに表示する */
export function CropSourceStatus({
  source,
  onClose,
}: {
  source: Exclude<CropSource, { status: "ready" }>;
  onClose: () => void;
}) {
  if (source.status === "none") {
    return null;
  }
  return (
    <div className={styles.body}>
      {source.status === "error" ? (
        <p role="alert" className={styles.error}>
          {source.message}
        </p>
      ) : (
        <p role="status" className={styles.message}>
          写真を読み込んでいます。数秒かかることがあります
        </p>
      )}
      <div>
        <Button variant="secondary" onPress={onClose}>
          {source.status === "error" ? "閉じる" : "キャンセル"}
        </Button>
      </div>
    </div>
  );
}

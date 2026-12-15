"use client";

import type { ReactNode } from "react";
import {
  Modal as AriaModal,
  Dialog,
  Heading,
  ModalOverlay,
} from "react-aria-components";
import { TbX } from "react-icons/tb";
import { IconButton } from "../Button/IconButton";
import { CatEarFrame } from "../CatEarFrame/CatEarFrame";
import styles from "./Modal.module.css";

export type ModalSize = "md" | "lg";

export type ModalProps = {
  open: boolean;
  title?: ReactNode;
  onClose: () => void;
  /** md: 確認ダイアログ向け（既定）。lg: 画像・動画の表示など幅を広く使う用途向け */
  size?: ModalSize;
  /**
   * 外側を押す・Escape キーで閉じられるか（既定は閉じられる）。false のときは、中のボタンで
   * 選ぶまで閉じない
   */
  isDismissable?: boolean;
  /**
   * 右上の閉じるボタン（✕）の読み上げ用のラベル。押したときは `onClose` を呼ぶ。
   * 閉じられるモーダル（`isDismissable` が true）では、省略しても「閉じる」で必ず出す。
   * 閉じられないモーダルでは、指定したときだけ出す
   */
  closeButtonLabel?: string;
  /**
   * 見出しの下の中身。お礼の案内など、見出しと閉じるボタンだけのモーダルでは省略する
   * （見出しの下の余白も取らない）
   */
  children?: ReactNode;
};

export function Modal({
  open,
  title,
  onClose,
  size = "md",
  isDismissable = true,
  closeButtonLabel: closeButtonLabelProp,
  children,
}: ModalProps) {
  const closeButtonLabel =
    closeButtonLabelProp ?? (isDismissable ? "閉じる" : undefined);
  const heading = title ? (
    <Heading slot="title" className={styles.title}>
      {title}
    </Heading>
  ) : null;

  return (
    <ModalOverlay
      isOpen={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          onClose();
        }
      }}
      isDismissable={isDismissable}
      isKeyboardDismissDisabled={!isDismissable}
      className={styles.overlay}
    >
      <AriaModal className={`${styles.modal} ${styles[size]}`}>
        <Dialog className={styles.dialog}>
          <CatEarFrame variant="elevated" className={styles.panel}>
            {/*
             * 見出しと閉じるボタンはスクロールする領域の外に置く。中身が長くても上に残り、
             * 閉じるボタンを右に寄せても、スクロールする領域からはみ出さない
             */}
            {closeButtonLabel ? (
              <div className={styles.header}>
                {heading}
                <IconButton
                  icon={TbX}
                  aria-label={closeButtonLabel}
                  className={styles.closeButton}
                  onPress={onClose}
                />
              </div>
            ) : (
              heading
            )}
            {children != null ? (
              <div className={styles.scrollArea}>{children}</div>
            ) : null}
          </CatEarFrame>
        </Dialog>
      </AriaModal>
    </ModalOverlay>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Button, Modal } from "@/components/ui";
import { cropProfileImage } from "@/features/cats/presentation/cropProfileImage";
import {
  ProfileCropEditor,
  type ProfileCropSelection,
} from "@/features/cats/presentation/ProfileCropEditor";
import { CropSourceStatus } from "./CropSourceStatus";
import styles from "./SquareImageCropModal.module.css";
import { useCropSource } from "./useCropSource";

type SquareImageCropModalProps = {
  /** 切り抜く元の画像。null のときはモーダルを閉じる */
  file: File | null;
  title: string;
  onClose: () => void;
  /** 正方形に切り抜いた JPEG（ファイル名は元の名前の拡張子を .jpg にしたもの） */
  onCropped: (file: File) => void;
};

/** 元のファイル名の拡張子を .jpg に変える（添付のプレビューの代替テキストなどに使われるため） */
function toJpegFileName(name: string) {
  const base = name.replace(/\.[^.]*$/, "");
  return `${base || "image"}.jpg`;
}

/**
 * 選んだ画像を正方形に切り抜くモーダル。プロフィール画像と同じ切り抜き UI（`ProfileCropEditor`）を使い、
 * 決定するとブラウザで切り抜いた JPEG を返す（アップロードは呼び出し側が行う）
 */
export function SquareImageCropModal({
  file,
  title,
  onClose,
  onCropped,
}: SquareImageCropModalProps) {
  const source = useCropSource(file);
  const [cropSelection, setCropSelection] =
    useState<ProfileCropSelection | null>(null);
  const [isCropping, setIsCropping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 選び直したら、前の画像の選択を捨てる
  // biome-ignore lint/correctness/useExhaustiveDependencies: file が変わったときだけ動かす
  useEffect(() => {
    setCropSelection(null);
    setError(null);
  }, [file]);

  const close = () => {
    if (!isCropping) {
      onClose();
    }
  };

  const confirmCrop = async () => {
    if (!file || source.status !== "ready" || !cropSelection) {
      return;
    }
    setIsCropping(true);
    setError(null);
    try {
      const cropped = await cropProfileImage(
        source.url,
        cropSelection.area,
        cropSelection.rotation,
        toJpegFileName(file.name),
      );
      onCropped(cropped);
    } catch (cropError) {
      setError(
        cropError instanceof Error
          ? cropError.message
          : "画像の切り抜きに失敗しました",
      );
    } finally {
      setIsCropping(false);
    }
  };

  return (
    <Modal open={file != null} onClose={close} title={title}>
      {source.status === "ready" ? (
        <div className={styles.body}>
          <ProfileCropEditor
            imageUrl={source.url}
            onChange={setCropSelection}
          />
          {error ? <p className={styles.error}>{error}</p> : null}
          <div className={styles.buttonRow}>
            <Button
              variant="primary"
              isDisabled={isCropping || cropSelection == null}
              onPress={confirmCrop}
            >
              {isCropping ? "切り抜き中..." : "この範囲で決定する"}
            </Button>
            <Button variant="secondary" isDisabled={isCropping} onPress={close}>
              キャンセル
            </Button>
          </div>
        </div>
      ) : (
        <CropSourceStatus source={source} onClose={close} />
      )}
    </Modal>
  );
}

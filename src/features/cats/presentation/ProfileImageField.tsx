"use client";

import { getButtonClassName } from "@canshi/shared/ui/buttonStyles";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { type ReactNode, useEffect, useId, useState } from "react";
import { Button as AriaButton, FileTrigger } from "react-aria-components";
import { TbPhotoPlus, TbTrash } from "react-icons/tb";
import { Button, Modal } from "@/components/ui";
import { CropSourceStatus } from "@/features/media/presentation/CropSourceStatus";
import {
  IMAGE_FILE_TYPES,
  isImageFile,
} from "@/features/media/presentation/imageFile";
import { uploadPendingMedia } from "@/features/media/presentation/upload";
import { useCropSource } from "@/features/media/presentation/useCropSource";
import { useDiscardPendingMedia } from "@/features/media/presentation/useDiscardPendingMedia";
import {
  PROFILE_IMAGE_ACTION_FIELD,
  PROFILE_IMAGE_ASSET_ID_FIELD,
} from "../domain/profileImageForm";
import { cropProfileImage } from "./cropProfileImage";
import {
  ProfileCropEditor,
  type ProfileCropSelection,
} from "./ProfileCropEditor";
import styles from "./ProfileImageField.module.css";

type ProfileImageFieldProps = {
  /** 保存済みの画像の asset ID（未設定なら null） */
  currentAssetId: string | null;
  /** 保存したときの見た目のプレビュー。画像を外す・未設定のときは null を渡す */
  renderPreview: (assetId: string | null) => ReactNode;
  /** 画像を選び直した・外したときに表示する、保存ボタンを押すよう促す案内 */
  pendingNote: string;
  /** 画像の種類の呼び方（ファイル入力のラベルや切り抜きモーダルの見出しに使う） */
  imageLabel?: string;
  /** 切り抜き・アップロード中は true（フォームの送信を止めるため） */
  onBusyChange: (isBusy: boolean) => void;
  isDisabled?: boolean;
};

/** 保存時にプロフィール画像をどうするか */
type Selection =
  { type: "keep" } | { type: "set"; assetId: string } | { type: "remove" };

/**
 * 猫のプロフィール画像・ユーザーのアイコン画像の入力欄。画像を選ぶと切り抜き用のモーダルを開き、
 * 正方形に切り抜いた画像をブラウザで作ってから下書きとしてアップロードする。
 * フォームの保存時に asset ID を送り、保存アクション（`updateCatAction` など）が画像として紐付ける
 */
export function ProfileImageField({
  currentAssetId,
  renderPreview,
  pendingNote,
  imageLabel = "プロフィール画像",
  onBusyChange,
  isDisabled = false,
}: ProfileImageFieldProps) {
  const inputId = useId();
  const discardPendingMedia = useDiscardPendingMedia();
  const [selection, setSelection] = useState<Selection>({ type: "keep" });
  // 切り抜き中の元画像
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const source = useCropSource(sourceFile);
  const [cropSelection, setCropSelection] =
    useState<ProfileCropSelection | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onBusyChange(isUploading || sourceFile != null);
  }, [isUploading, sourceFile, onBusyChange]);

  /** 保存前に選び直した・外した下書きは不要になるため消しておく（失敗しても期限切れで消える） */
  const discardSelectedDraft = () => {
    if (selection.type === "set") {
      discardPendingMedia(selection.assetId);
    }
  };

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) {
      return;
    }
    // 切り抜いた後の小さな画像をアップロードするため、元画像のサイズは問わない
    if (!isImageFile(file)) {
      setError("画像を選んでください");
      return;
    }
    setError(null);
    setCropSelection(null);
    setSourceFile(file);
  };

  const closeCropModal = () => {
    if (!isUploading) {
      setSourceFile(null);
    }
  };

  const confirmCrop = async () => {
    if (source.status !== "ready" || !cropSelection) {
      return;
    }
    setIsUploading(true);
    setError(null);
    try {
      const file = await cropProfileImage(
        source.url,
        cropSelection.area,
        cropSelection.rotation,
      );
      const asset = await uploadPendingMedia(file);
      discardSelectedDraft();
      setSelection({ type: "set", assetId: asset.id });
      setSourceFile(null);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "画像のアップロードに失敗しました",
      );
    } finally {
      setIsUploading(false);
    }
  };

  const removeImage = () => {
    discardSelectedDraft();
    setSelection({ type: "remove" });
    setError(null);
  };

  const previewAssetId =
    selection.type === "set"
      ? selection.assetId
      : selection.type === "remove"
        ? null
        : currentAssetId;

  return (
    <div className={styles.field}>
      <div className={styles.body}>
        {renderPreview(previewAssetId)}
        <div className={styles.controls}>
          <FileTrigger
            // FileTrigger の props は id を受け付けないため、描画された input に直接付ける
            ref={(input) => {
              if (input) {
                input.id = inputId;
              }
            }}
            acceptedFileTypes={IMAGE_FILE_TYPES}
            onSelect={handleFiles}
          >
            <AriaButton
              className={getButtonClassName("secondary")}
              isDisabled={isDisabled || isUploading}
            >
              <ScaledIcon icon={TbPhotoPlus} aria-hidden="true" size={18} />
              {previewAssetId ? "画像を変更する" : "画像を選ぶ"}
            </AriaButton>
          </FileTrigger>
          {previewAssetId ? (
            <Button
              variant="secondary"
              isDisabled={isDisabled || isUploading}
              onPress={removeImage}
              leftIcon={TbTrash}
            >
              画像を外す
            </Button>
          ) : null}
        </div>
      </div>
      <label htmlFor={inputId} className={styles.visuallyHidden}>
        {imageLabel}のファイル
      </label>
      {selection.type !== "keep" ? (
        <p className={styles.note}>{pendingNote}</p>
      ) : null}
      {error && sourceFile == null ? (
        <p className={styles.error}>{error}</p>
      ) : null}

      <input
        type="hidden"
        name={PROFILE_IMAGE_ACTION_FIELD}
        value={selection.type}
      />
      {selection.type === "set" ? (
        <input
          type="hidden"
          name={PROFILE_IMAGE_ASSET_ID_FIELD}
          value={selection.assetId}
        />
      ) : null}

      <Modal
        open={sourceFile != null}
        onClose={closeCropModal}
        title={`${imageLabel}の範囲を選ぶ`}
      >
        {source.status === "ready" ? (
          <div className={styles.modalBody}>
            <ProfileCropEditor
              imageUrl={source.url}
              onChange={setCropSelection}
            />
            {error ? <p className={styles.error}>{error}</p> : null}
            <div className={styles.buttonRow}>
              <Button
                variant="primary"
                isDisabled={isUploading || cropSelection == null}
                onPress={confirmCrop}
              >
                {isUploading ? "アップロード中..." : "この範囲で決定する"}
              </Button>
              <Button
                variant="secondary"
                isDisabled={isUploading}
                onPress={closeCropModal}
              >
                キャンセル
              </Button>
            </div>
          </div>
        ) : (
          <CropSourceStatus source={source} onClose={closeCropModal} />
        )}
      </Modal>
    </div>
  );
}

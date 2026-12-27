"use client";

import { useEffect, useState } from "react";
import { isHeicFile, loadImage } from "./imageFile";
import { uploadPendingMedia } from "./upload";
import { useDiscardPendingMedia } from "./useDiscardPendingMedia";

export type CropSource =
  /** ファイルを選んでいない */
  | { status: "none" }
  /** HEIC を、表示できる形に変換している */
  | { status: "converting" }
  | { status: "ready"; url: string }
  | { status: "error"; message: string };

/**
 * 切り抜く画像の URL を用意する。HEIC を表示できないブラウザ（Safari 以外）では、サーバーに下書きとして送って JPEG に
 * 変換したものを使う。変換した下書きは、切り抜きを終えたら消す
 */
export function useCropSource(file: File | null): CropSource {
  const [source, setSource] = useState<CropSource>({ status: "none" });
  const discardPendingMedia = useDiscardPendingMedia();

  useEffect(() => {
    if (!file) {
      setSource({ status: "none" });
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const aborter = new AbortController();
    let draftId: string | null = null;

    const convert = async () => {
      setSource({ status: "converting" });
      const displayable = await loadImage(objectUrl).then(
        () => true,
        () => false,
      );
      if (aborter.signal.aborted) {
        return;
      }
      if (displayable) {
        setSource({ status: "ready", url: objectUrl });
        return;
      }
      try {
        const asset = await uploadPendingMedia(file, {
          signal: aborter.signal,
        });
        if (aborter.signal.aborted) {
          discardPendingMedia(asset.id);
          return;
        }
        draftId = asset.id;
        setSource({ status: "ready", url: asset.url });
      } catch (error) {
        if (!aborter.signal.aborted) {
          setSource({
            status: "error",
            message:
              error instanceof Error
                ? error.message
                : "画像を読み込めませんでした",
          });
        }
      }
    };

    if (isHeicFile(file)) {
      void convert();
    } else {
      setSource({ status: "ready", url: objectUrl });
    }
    return () => {
      aborter.abort();
      URL.revokeObjectURL(objectUrl);
      if (draftId) {
        discardPendingMedia(draftId);
      }
    };
  }, [file, discardPendingMedia]);

  return source;
}

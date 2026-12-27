import { formatBytes, type MediaLimits } from "../domain/limits";
import type { MediaAssetView } from "../domain/view";
import { createVideoThumbnail } from "./videoThumbnail";

/**
 * ブラウザからアップロード API（POST /api/media・POST /api/media/uploads）を呼ぶクライアント側ヘルパー。
 * 画像はそのまま送り、サムネイルはサーバーで作る。動画はサーバーで読めないため、切り出した 1 場面を一緒に送る
 */

export const MEDIA_UPLOAD_ENDPOINT = "/api/media";

/** 記録に紐付けない下書きのアップロード先（フォームでファイルを選んだ時点で呼ぶ） */
export const PENDING_MEDIA_UPLOAD_ENDPOINT = "/api/media/uploads";

export type UploadMediaInput = {
  file: File;
  recordType: string;
  recordId: string;
};

export type UploadMediaResponse = { asset: MediaAssetView };

export class MediaUploadRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "MediaUploadRequestError";
    this.status = status;
  }
}

export function isVideoFile(file: File) {
  return file.type.startsWith("video/");
}

/** 本体と、動画なら切り出した 1 場面をフォームに詰める */
async function appendMediaFile(formData: FormData, file: File) {
  formData.set("file", file);
  if (isVideoFile(file)) {
    // 動画では必須。切り出せなければアップロード自体を諦める
    const thumbnail = await createVideoThumbnail(file);
    formData.set("thumbnail", thumbnail.blob, "thumbnail.jpg");
  }
}

function parseUploadResponse(status: number, payload: unknown): MediaAssetView {
  const body = payload as UploadMediaResponse | { error?: string } | null;
  if (status < 200 || status >= 300 || !body || !("asset" in body)) {
    const message =
      body && "error" in body && body.error
        ? body.error
        : "アップロードに失敗しました";
    throw new MediaUploadRequestError(message, status);
  }
  return body.asset;
}

export async function uploadMedia({
  file,
  recordType,
  recordId,
}: UploadMediaInput): Promise<MediaAssetView> {
  const formData = new FormData();
  formData.set("recordType", recordType);
  formData.set("recordId", recordId);
  await appendMediaFile(formData, file);

  const response = await fetch(MEDIA_UPLOAD_ENDPOINT, {
    method: "POST",
    body: formData,
  });
  const payload = await response.json().catch(() => null);
  return parseUploadResponse(response.status, payload);
}

export type UploadPendingMediaOptions = {
  /** 送信の進捗（0〜1）。動画の場面を切り出している間は呼ばない */
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
};

/**
 * 記録に紐付けない下書きとしてアップロードする。
 * 進捗を知るため fetch ではなく XMLHttpRequest（`upload.onprogress`）で送る
 */
export async function uploadPendingMedia(
  file: File,
  { onProgress, signal }: UploadPendingMediaOptions = {},
): Promise<MediaAssetView> {
  const formData = new FormData();
  await appendMediaFile(formData, file);
  signal?.throwIfAborted();

  return new Promise<MediaAssetView>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", PENDING_MEDIA_UPLOAD_ENDPOINT);
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(event.loaded / event.total);
      }
    };
    xhr.onload = () => {
      try {
        resolve(parseUploadResponse(xhr.status, xhr.response));
      } catch (error) {
        reject(error);
      }
    };
    xhr.onerror = () => {
      reject(new MediaUploadRequestError("通信に失敗しました", 0));
    };
    xhr.onabort = () => {
      reject(new DOMException("アップロードを中止しました", "AbortError"));
    };
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(formData);
  });
}

export type FileValidationInput = {
  /** 動画の添付を許可するか */
  allowVideo: boolean;
  limits: MediaLimits;
};

const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif)$/i;
const VIDEO_EXTENSIONS = /\.(mp4|m4v|webm|mov)$/i;

/**
 * ファイル選択時にブラウザ側で行う事前チェック。
 * サーバー側でも同じ判定（先頭バイト・上限）を行うため、ここでは利用者に早く知らせるための簡易判定に留める。
 * 問題があればエラーメッセージ、なければ null を返す
 */
export function validateFileForUpload(
  file: File,
  { allowVideo, limits }: FileValidationInput,
): string | null {
  const isVideo = isVideoFile(file) || VIDEO_EXTENSIONS.test(file.name);
  const isImage =
    file.type.startsWith("image/") || IMAGE_EXTENSIONS.test(file.name);
  if (isVideo) {
    if (!allowVideo) {
      return "動画は添付できません";
    }
    if (file.size > limits.maxVideoBytes) {
      return `動画は ${formatBytes(limits.maxVideoBytes)} 以下にしてください`;
    }
    return null;
  }
  if (!isImage) {
    return "対応していない形式です（画像は JPEG／PNG／WebP／GIF）";
  }
  if (file.size > limits.maxImageBytes) {
    return `画像は ${formatBytes(limits.maxImageBytes)} 以下にしてください`;
  }
  return null;
}

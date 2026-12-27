/** ファイルを選ぶ欄の `accept`。`image/*` だけでは、パソコンによって HEIC を選べないため、拡張子も書く */
export const IMAGE_FILE_TYPES = ["image/*", ".heic", ".heif"];

const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif|heic|heif)$/i;
const HEIC_EXTENSIONS = /\.(heic|heif)$/i;
const HEIC_TYPES = ["image/heic", "image/heif"];

/** 画像か。ブラウザによっては、HEIC の `type` が空になるため、拡張子でも見分ける */
export function isImageFile(file: File) {
  return file.type.startsWith("image/") || IMAGE_EXTENSIONS.test(file.name);
}

export function isHeicFile(file: File) {
  return HEIC_TYPES.includes(file.type) || HEIC_EXTENSIONS.test(file.name);
}

/** ブラウザで画像を読む。表示できない形式なら失敗する */
export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("画像を読み込めませんでした"));
    image.src = url;
  });
}

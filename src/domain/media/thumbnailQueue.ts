/**
 * サムネイルを作る順番待ちの決まり。アップロードの応答を返した後に 1 回作り、作れなかったものを定期実行で作り直す
 * （`src/features/media/application/thumbnails.ts`）
 */

/** 作ろうとする回数の上限。何度やっても失敗する画像に、時間を使い続けないようにする */
export const MAX_THUMBNAIL_ATTEMPTS = 5;

/** アップロードの直後に作っているものと重ならないよう、定期実行で対象にするまでの時間 */
export const THUMBNAIL_RETRY_DELAY_MS = 2 * 60 * 1000;

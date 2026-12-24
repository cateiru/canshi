/** 本体は保存できて、添付だけを保存できなかった理由 */
export type MediaSaveErrorCode =
  /** 添付先の記録がない（保存の後に削除された・家から外された） */
  | "record_not_found"
  /** 指定された添付の一部が見つからない。見つかった添付は保存している */
  | "media_not_found"
  /** R2・D1 のエラー。もう一度保存すれば直ることがある */
  | "failed";

/** `message` は利用者に見せる文言 */
export type MediaSaveError = { code: MediaSaveErrorCode; message: string };

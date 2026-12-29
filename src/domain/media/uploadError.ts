/** アップロードされたファイルを受け付けられないとき・保存できないときのエラー。`message` は利用者に見せる */
export class MediaUploadError extends Error {
  /** 応答のステータス */
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "MediaUploadError";
    this.status = status;
  }
}

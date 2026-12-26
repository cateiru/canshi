/**
 * 呼び出し側に返すエラー。本文の形とステータスの意味は、Go のサーバー（`container/errors.go`）と揃える。
 *
 * - 4xx：その画像は何度送っても処理できない
 * - 503：今は処理できない（混んでいる・コンテナが起動しない）。後でやり直す
 * - それ以外の 5xx：処理に失敗した。やり直す回数を限る
 */
export class ImageError extends Error {
  override readonly name = "ImageError";

  constructor(
    readonly status: number,
    readonly code:
      | "not_found"
      | "too_large"
      | "busy"
      | "container_unavailable"
      | "container_failed"
      | "timeout",
    options?: ErrorOptions,
  ) {
    super(code, options);
  }

  toResponse(): Response {
    return Response.json(
      { error: { code: this.code } },
      { status: this.status },
    );
  }
}

/** ページが見つからないことを表す例外（`notFound()` が投げる）。`src/app/PageBoundary.tsx` が 404 の表示にする */
export class NotFoundError extends Error {
  override name = "NotFoundError";

  constructor() {
    super("ページが見つかりません");
  }
}

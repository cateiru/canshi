import { logError } from "./logError";

/** 応答を返すのを待たせずに行う処理（アクセスの記録・サムネイルの作成など）を登録する */
export type Defer = (task: () => Promise<void>) => void;

/** Worker の `waitUntil` で登録する。応答は返し終えているため、失敗は利用者に伝えずログにだけ残す */
export function deferWith(ctx: Pick<ExecutionContext, "waitUntil">): Defer {
  return (task) =>
    ctx.waitUntil(
      task().catch((error) => {
        logError("応答の後の処理に失敗しました", error);
      }),
    );
}

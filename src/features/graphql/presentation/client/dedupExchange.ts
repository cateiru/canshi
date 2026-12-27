import type { Exchange } from "urql";
import { filter, pipe, tap } from "wonka";

/**
 * 同じ読み取りの通信中は、もう一度送らない。書き込みの応答で一覧が古くなると、Graphcache が自分で読み直しを始め、
 * その直後に画面も `reload` で同じものを読むため、これがないと 2 回送る。
 *
 * 書き込みが終わる前に送った読み取りは、書き込みの前の内容を返すかもしれないため、その後の読み取りをまとめない。
 * 通信の直前に置く（Graphcache より後ろなので、書き込みの応答を先に受け取れる）
 */
export const dedupExchange: Exchange =
  ({ forward }) =>
  (operations$) => {
    const reading = new Set<number>();
    return pipe(
      operations$,
      filter((operation) => {
        if (operation.kind === "teardown") {
          reading.delete(operation.key);
          return true;
        }
        if (operation.kind !== "query") {
          return true;
        }
        if (reading.has(operation.key)) {
          return false;
        }
        reading.add(operation.key);
        return true;
      }),
      forward,
      tap(({ operation }) => {
        if (operation.kind === "mutation") {
          reading.clear();
        } else {
          reading.delete(operation.key);
        }
      }),
    );
  };

import DataLoader from "dataloader";
import type { GraphqlContext } from "./context";

/**
 * 1 回のクエリの中で、同じ種類の読み取りをまとめて行う loader を作る。猫や記録ごとのリゾルバーから
 * `load` を呼ぶと、同じタイミングのものを 1 回の `batch` にまとめるため、D1 への往復が件数だけ増えない。
 *
 * - loader は、リクエスト（`ctx`）と引数（`args`）ごとに作る。ほかの人のリクエストとは混ざらない
 * - 結果は使い回さない。1 回のリクエストで続けて書き込んだときに、古い値を返さないようにするため
 * - `batch` は、キーごとの値を Map で返す。キーは重なることがある
 */
export function graphqlLoader<Value, Args = null>(
  batch: (
    keys: readonly string[],
    args: Args,
    ctx: GraphqlContext,
  ) => Promise<ReadonlyMap<string, Value>>,
) {
  const loaders = new WeakMap<
    GraphqlContext,
    Map<string, DataLoader<string, Value | undefined>>
  >();
  return (ctx: GraphqlContext, args: Args) => {
    const byArgs = loaders.get(ctx) ?? new Map();
    loaders.set(ctx, byArgs);
    const argsKey = JSON.stringify(args);
    let loader: DataLoader<string, Value | undefined> | undefined =
      byArgs.get(argsKey);
    if (!loader) {
      loader = new DataLoader(
        async (keys) => {
          const values = await batch(keys, args, ctx);
          return keys.map((key) => values.get(key));
        },
        { cache: false },
      );
      byArgs.set(argsKey, loader);
    }
    return loader;
  };
}

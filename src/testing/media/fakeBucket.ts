/**
 * テスト用の R2 の代わり。`keys` に、保存してあるオブジェクトのキーを持つ。`keys` で渡したものは中身を持たず、
 * 読むと空になる
 */
export function createFakeBucket(keys: Iterable<string> = []) {
  const stored = new Set(keys);
  const contents = new Map<string, Uint8Array<ArrayBuffer>>();
  const bucket = {
    get: async (key: string) =>
      stored.has(key)
        ? {
            blob: async () => new Blob([contents.get(key) ?? new Uint8Array()]),
          }
        : null,
    put: async (key: string, value: BodyInit) => {
      contents.set(
        key,
        new Uint8Array(await new Response(value).arrayBuffer()),
      );
      stored.add(key);
    },
    delete: async (target: string | string[]) => {
      for (const key of [target].flat()) {
        stored.delete(key);
        contents.delete(key);
      }
    },
  } as unknown as R2Bucket;
  return { bucket, keys: stored, contents };
}

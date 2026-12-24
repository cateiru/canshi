/** テスト用の R2 の代わり。`keys` に、保存してあるオブジェクトのキーを持つ。中身は持たず、読むと空になる */
export function createFakeBucket(keys: Iterable<string> = []) {
  const stored = new Set(keys);
  const bucket = {
    get: async (key: string) =>
      stored.has(key) ? { blob: async () => new Blob([]) } : null,
    delete: async (target: string | string[]) => {
      for (const key of [target].flat()) {
        stored.delete(key);
      }
    },
  } as unknown as R2Bucket;
  return { bucket, keys: stored };
}

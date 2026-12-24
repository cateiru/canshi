/** テスト用の R2 の代わり。`keys` に、保存してあるオブジェクトのキーを持つ */
export function createFakeBucket(keys: Iterable<string> = []) {
  const stored = new Set(keys);
  const bucket = {
    delete: async (target: string | string[]) => {
      for (const key of [target].flat()) {
        stored.delete(key);
      }
    },
  } as unknown as R2Bucket;
  return { bucket, keys: stored };
}

// 生成された雛形を書き換えたもの。`make codegen` では上書きされない

import ApolloAPI

nonisolated enum SchemaConfiguration: ApolloAPI.SchemaConfiguration {
  /// 読んだデータを、型と `id` ごとに 1 つにまとめる。どの画面で読んでも同じものになり、書き込みの応答で返したものは
  /// ほかの画面にも反映される。`id` を持たない型は、読んだ場所（親の項目）ごとに持つ
  static func cacheKeyInfo(for type: ApolloAPI.Object, object: ApolloAPI.ObjectData) -> CacheKeyInfo? {
    guard let id = object["id"] as? String else { return nil }
    return CacheKeyInfo(id: id)
  }
}

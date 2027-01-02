import Apollo
import ApolloAPI
import SwiftUI

/// 画面に表示し続けるデータ。`@State` で持ち、`View.reading(_:)` を付けた画面が見えているあいだだけ読む。
///
/// - 画面が見えるたびに読み直す。前に読んだものがあれば、先にそれを出す
/// - 書き込みの後（`GraphqlClient.perform`）に読み直す
/// - ほかの画面で読んだものや、書き込みの応答で、同じデータが変わったら反映する
///
/// 読む引数を変えるときは、新しいものを作って入れ替える。編集画面の初期値は、入力の途中で変わらないよう
/// `GraphqlClient.fetch` で読む
@Observable
final class GraphqlQuery<Query: GraphQLQuery> where Query.ResponseFormat == SingleResponseFormat {
    let query: Query
    /// 最後に読めたもの。読み直しに失敗しても残る
    private(set) var data: Query.Data?
    /// 最後の読み込みの失敗。次に読めたら消える
    private(set) var error: RequestError?

    @ObservationIgnored private var watcher: GraphQLQueryWatcher<Query>?
    @ObservationIgnored private var reloads: [CheckedContinuation<Void, Never>] = []

    init(_ query: Query) {
        self.query = query
    }

    /// 読み直し、終わるまで待つ。失敗は投げずに `error` に入れる。画面が見えていなければ何もしない（次に見えたときに読むため）
    func reload() async {
        guard let watcher else { return }
        await withCheckedContinuation { continuation in
            reloads.append(continuation)
            // 前の読み込みは取り消される。書き込みの前に読み始めた古い値で、上書きしない
            Task { await watcher.fetch(cachePolicy: .networkOnly) }
        }
    }

    /// 取り消されるまで読み続ける。`View.reading(_:)` から呼ぶ
    func run(with client: GraphqlClient) async {
        let (results, continuation) = AsyncStream.makeStream(of: Result<GraphQLResponse<Query>, any Error>.self)
        let watcher = await client.watch(query) { continuation.yield($0) }
        self.watcher = watcher
        let registration = client.addReload { [weak self] in await self?.reload() }

        for await result in results {
            receive(result)
        }

        client.removeReload(registration)
        watcher.cancel()
        // 画面が消えてすぐ見えたときは、次の読み込みがもう始まっていることがある
        if self.watcher === watcher {
            self.watcher = nil
            finishReloads()
        }
    }

    private func receive(_ result: Result<GraphQLResponse<Query>, any Error>) {
        do {
            let response = try result.get()
            data = try response.successfulData()
            guard response.source == .server else { return }
            error = nil
        } catch {
            guard let error = RequestError.converting(error) as? RequestError else { return }
            self.error = error
        }
        finishReloads()
    }

    private func finishReloads() {
        let finished = reloads
        reloads = []
        for continuation in finished {
            continuation.resume()
        }
    }
}

extension View {
    /// 画面が見えているあいだ、`query` を読む。環境に `GraphqlClient` が要る
    func reading<Query: GraphQLQuery>(_ query: GraphqlQuery<Query>) -> some View {
        modifier(ReadingModifier(query: query))
    }
}

private struct ReadingModifier<Query: GraphQLQuery>: ViewModifier
where Query.ResponseFormat == SingleResponseFormat {
    let query: GraphqlQuery<Query>
    @Environment(GraphqlClient.self) private var client

    func body(content: Content) -> some View {
        content.task(id: ObjectIdentifier(query)) { await query.run(with: client) }
    }
}

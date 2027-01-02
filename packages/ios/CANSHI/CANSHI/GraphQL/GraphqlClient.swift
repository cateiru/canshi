import Apollo
import ApolloAPI
import Foundation

/// GraphQL（`/api/app/graphql`）の読み書き。失敗は `RequestError`、取り消しは `CancellationError` にして投げる。
///
/// 読んだデータはメモリーにだけ持ち、アプリを終えると消える
@Observable
final class GraphqlClient {
    typealias ReloadID = UUID

    private let apollo: ApolloClient
    @ObservationIgnored private var reloads: [ReloadID: () async -> Void] = [:]

    init(
        server: ServerConfiguration = .current, session: any ApolloURLSession = URLSession.graphql,
        userAgent: String = AppUserAgent.current, accessToken: @escaping AccessTokenProvider
    ) {
        let store = ApolloStore()
        let transport = RequestChainNetworkTransport(
            urlSession: session,
            interceptorProvider: GraphqlInterceptorProvider(accessToken: accessToken),
            store: store,
            endpointURL: server.graphqlURL,
            additionalHeaders: ["User-Agent": userAgent])
        // Apollo の名前と版は、サーバーで使わないため送らない
        apollo = ApolloClient(networkTransport: transport, store: store, clientAwarenessMetadata: .none)
    }

    /// サーバーから 1 回だけ読む。編集画面の初期値のように、古い値を使ってはいけないときに使う
    func fetch<Query: GraphQLQuery>(_ query: Query) async throws -> Query.Data
    where Query.ResponseFormat == SingleResponseFormat {
        try await Self.data { [apollo] in try await apollo.fetch(query: query, cachePolicy: .networkOnly) }
    }

    /// 書き込む。終わったら、見えている画面のデータ（`GraphqlQuery`）を読み直させる。
    ///
    /// 失敗したときも読み直す。応答を受け取れなかっただけで、書き込みは終わっていることがあるため
    func perform<Mutation: GraphQLMutation>(_ mutation: Mutation) async throws -> Mutation.Data
    where Mutation.ResponseFormat == SingleResponseFormat {
        defer {
            for reload in reloads.values {
                Task { await reload() }
            }
        }
        return try await Self.data { [apollo] in try await apollo.perform(mutation: mutation) }
    }

    /// 読んだものを `handler` に渡し続ける。画面からは `GraphqlQuery` を使う
    func watch<Query: GraphQLQuery>(
        _ query: Query, handler: @escaping GraphQLQueryWatcher<Query>.ResultHandler
    ) async -> GraphQLQueryWatcher<Query> {
        await apollo.watch(query: query, cachePolicy: .cacheAndNetwork, resultHandler: handler)
    }

    /// 書き込みの後に呼ぶものを足す
    func addReload(_ reload: @escaping () async -> Void) -> ReloadID {
        let id = ReloadID()
        reloads[id] = reload
        return id
    }

    func removeReload(_ id: ReloadID) {
        reloads[id] = nil
    }

    private static func data<Operation: GraphQLOperation>(
        _ send: () async throws -> GraphQLResponse<Operation>
    ) async throws -> Operation.Data {
        do {
            return try await send().successfulData()
        } catch {
            throw RequestError.converting(error)
        }
    }
}

nonisolated extension GraphQLResponse {
    /// エラーのない応答の中身。1 つでもエラーがあれば投げる
    func successfulData() throws -> Operation.Data {
        if let error = RequestError(graphqlErrors: errors) { throw error }
        guard let data else { throw RequestError.server }
        return data
    }
}

nonisolated extension URLSession {
    /// ログインは `Authorization` で送るため、Cookie は使わない。利用者のデータを端末に残さないよう、応答も保存しない
    static let graphql: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.urlCache = nil
        return URLSession(configuration: configuration)
    }()
}

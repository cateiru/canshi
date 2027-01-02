import Apollo
import ApolloAPI
import Foundation

/// GraphQL（`/api/app/graphql`）の読み書き。失敗は `RequestError`、取り消しは `CancellationError` にして投げる。
///
/// 読んだデータはメモリーにだけ持ち、アプリを終えると消える
final class GraphqlClient {
    private let apollo: ApolloClient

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

    /// 書き込む
    func perform<Mutation: GraphQLMutation>(_ mutation: Mutation) async throws -> Mutation.Data
    where Mutation.ResponseFormat == SingleResponseFormat {
        try await Self.data { [apollo] in try await apollo.perform(mutation: mutation) }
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

import Apollo
import ApolloAPI
import Foundation

/// `Authorization` に付けるアクセストークンを持つもの。ログインが終わっていれば、`RequestError.loginExpired` を投げる
protocol AccessTokenSource: AnyObject, Sendable {
    /// 今のアクセストークン。切れていれば作り直す
    func accessToken() async throws -> String
    /// `oldToken` がサーバーに断られたときに、代わりに使うもの
    func renewedAccessToken(replacing oldToken: String) async throws -> String
}

nonisolated struct GraphqlInterceptorProvider: InterceptorProvider {
    let accessTokens: any AccessTokenSource

    func httpInterceptors<Operation: GraphQLOperation>(for operation: Operation) -> [any HTTPInterceptor] {
        [ResponseCodeInterceptor(), AuthorizationInterceptor(accessTokens: accessTokens)]
    }

    func cacheInterceptor<Operation: GraphQLOperation>(for operation: Operation) -> any CacheInterceptor {
        SuccessfulResponseCacheInterceptor()
    }
}

/// `Authorization` にアクセストークンを付ける。断られたら（401）、作り直したもので 1 回だけ送り直す。
///
/// サーバーは、GraphQL を読む前にログインを確かめる。断られた書き込みは実行されていないため、送り直してよい
private nonisolated struct AuthorizationInterceptor: HTTPInterceptor {
    let accessTokens: any AccessTokenSource

    func intercept(request: URLRequest, next: NextHTTPInterceptorFunction) async throws -> HTTPResponse {
        let token = try await accessTokens.accessToken()
        let response = try await next(Self.authorized(request, with: token))
        guard response.response.statusCode == 401 else { return response }
        let renewedToken = try await accessTokens.renewedAccessToken(replacing: token)
        return try await next(Self.authorized(request, with: renewedToken))
    }

    private static func authorized(_ request: URLRequest, with token: String) -> URLRequest {
        var request = request
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        return request
    }
}

/// エラーのある応答をキャッシュに残さない。残すと、見つからなかった猫などが「null を正しく読めた」ことになり、
/// 次に開いたときにエラーにならない
private nonisolated struct SuccessfulResponseCacheInterceptor: CacheInterceptor {
    private let base = DefaultCacheInterceptor()

    func readCacheData<Request: GraphQLRequest>(
        from store: ApolloStore, request: Request
    ) async throws -> GraphQLResponse<Request.Operation>? {
        try await base.readCacheData(from: store, request: request)
    }

    func writeCacheData<Request: GraphQLRequest>(
        to store: ApolloStore, request: Request, response: ParsedResult<Request.Operation>
    ) async throws {
        guard response.result.errors?.isEmpty ?? true else { return }
        try await base.writeCacheData(to: store, request: request, response: response)
    }
}

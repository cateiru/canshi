import Apollo
import ApolloAPI
import Foundation

/// アクセストークンを返す。ログインしていなければ nil
typealias AccessTokenProvider = @Sendable () async throws -> String?

nonisolated struct GraphqlInterceptorProvider: InterceptorProvider {
    let accessToken: AccessTokenProvider

    func httpInterceptors<Operation: GraphQLOperation>(for operation: Operation) -> [any HTTPInterceptor] {
        [ResponseCodeInterceptor(), AuthorizationInterceptor(accessToken: accessToken)]
    }

    func cacheInterceptor<Operation: GraphQLOperation>(for operation: Operation) -> any CacheInterceptor {
        SuccessfulResponseCacheInterceptor()
    }
}

/// `Authorization` にアクセストークンを付ける
private nonisolated struct AuthorizationInterceptor: HTTPInterceptor {
    let accessToken: AccessTokenProvider

    func intercept(request: URLRequest, next: NextHTTPInterceptorFunction) async throws -> HTTPResponse {
        var request = request
        if let token = try await accessToken() {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        return try await next(request)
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

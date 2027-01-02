import Foundation
import Testing

@testable import CANSHI

@MainActor
struct GraphqlAuthorizationTests {
    private nonisolated static let renewed = StubSession.Reply.json(
        #"{"access_token":"new","token_type":"Bearer","expires_in":86400,"refresh_token":"new-refresh"}"#)

    /// 期限は切れていないのに、サーバーには断られるログイン
    private func session(_ server: StubSession) -> LoginSession {
        LoginSession(
            tokens: AuthTokens(accessToken: "old", refreshToken: "r", expiresAt: .distantFuture),
            api: AppAPI(server: .development, userAgent: "CANSHI/1.2.3", send: server.data),
            storage: StubTokenStorage()
        ) { _ in }
    }

    @Test("同時にいくつも断られても、1 回だけ作り直し、すべて送り直す")
    func resendGraphql() async throws {
        let server = StubSession { request in
            if request.url?.path() == "/api/app/login/token" { return Self.renewed }
            guard request.value(forHTTPHeaderField: "Authorization") == "Bearer new" else {
                return .json(
                    #"{"errors":[{"message":"ログインが必要です","extensions":{"code":"UNAUTHENTICATED"}}]}"#, status: 401)
            }
            return .json(#"{"data":{"households":[]}}"#)
        }
        let client = GraphqlClient(
            server: .development, session: server, accessTokens: session(server))
        let tasks = (0..<5).map { _ in Task { try await client.fetch(CanshiAPI.CatsQuery()) } }
        for task in tasks {
            #expect(try await task.value.households.isEmpty)
        }
        #expect(server.requests.filter { $0.url?.path() == "/api/app/login/token" }.count == 1)
    }

    @Test("送り直しても断られたら、くり返さずにエラーにする")
    func resendOnce() async {
        let body = #"{"errors":[{"message":"ログインが必要です","extensions":{"code":"UNAUTHENTICATED"}}]}"#
        let server = StubSession { request in
            request.url?.path() == "/api/app/login/token" ? Self.renewed : .json(body, status: 401)
        }
        let client = GraphqlClient(
            server: .development, session: server, accessTokens: session(server))
        await #expect(throws: RequestError(kind: .unauthenticated, message: "ログインが必要です")) {
            try await client.fetch(CanshiAPI.CatsQuery())
        }
        #expect(server.requests.count == 3)
    }
}

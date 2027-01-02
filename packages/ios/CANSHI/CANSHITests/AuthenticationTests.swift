import Foundation
import Testing

@testable import CANSHI

@MainActor
struct AuthenticationTests {
    private static let issued = StubSession.Reply.json(
        #"{"access_token":"a","token_type":"Bearer","expires_in":86400,"refresh_token":"r"}"#)
    private static let saved = AuthTokens(
        accessToken: "a", refreshToken: "r", expiresAt: .now.addingTimeInterval(3600))

    private func authentication(
        _ server: StubSession, _ storage: StubTokenStorage
    ) -> Authentication {
        Authentication(
            api: AppAPI(server: .development, userAgent: "CANSHI/1.2.3", send: server.data), storage: storage)
    }

    /// ブラウザでのログインを終えて、`query` を付けて戻ってきたときの URL
    private func callback(from url: URL, _ query: String) throws -> URL {
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
        let state = try #require(items?.first { $0.name == "state" }?.value)
        return try #require(URL(string: "app.canshi:/login/callback?\(query)&state=\(state)"))
    }

    private func isLoggedOut(_ authentication: Authentication, isExpired: Bool) -> Bool {
        if case .loggedOut(isExpired) = authentication.state { true } else { false }
    }

    private func session(_ authentication: Authentication) -> LoginSession? {
        if case .loggedIn(let session) = authentication.state { session } else { nil }
    }

    @Test("ログインすると、トークンを保存する")
    func logIn() async throws {
        let server = StubSession(Self.issued)
        let storage = StubTokenStorage()
        let authentication = authentication(server, storage)
        #expect(isLoggedOut(authentication, isExpired: false))
        try await authentication.logIn { try callback(from: $0, "code=c") }
        #expect(storage.tokens?.refreshToken == "r")
        #expect(try await session(authentication)?.accessToken() == "a")
        let body = String(decoding: try #require(server.requests.first?.httpBody), as: UTF8.self)
        #expect(body.contains("code=c"))
        #expect(body.contains("redirect_uri=app.canshi%3A%2Flogin%2Fcallback"))
    }

    @Test("コードが使えなければ、ログインできない")
    func invalidCode() async {
        let storage = StubTokenStorage()
        let authentication = authentication(
            StubSession(.json(#"{"error":"invalid_grant"}"#, status: 400)), storage)
        await #expect(throws: RequestError.loginFailed) {
            try await authentication.logIn { try callback(from: $0, "code=c") }
        }
        #expect(isLoggedOut(authentication, isExpired: false) && storage.tokens == nil)
    }

    @Test("保存したトークンがあれば、ログインしたまま始まる")
    func savedLogin() {
        #expect(session(authentication(StubTokenStorage(Self.saved))) != nil)
    }

    @Test("端末のロックで読めなければ、ログアウトにせず、後で読み直す")
    func lockedStorage() {
        let storage = StubTokenStorage(Self.saved, isLocked: true)
        let authentication = authentication(storage)
        guard case .unknown = authentication.state else {
            Issue.record("ログインしているか決めてしまっている")
            return
        }
        storage.unlock()
        authentication.restore()
        #expect(session(authentication) != nil)
    }

    @Test("トークンを作り直せなければ、ログインし直しにする")
    func expired() async throws {
        let server = StubSession(.json(#"{"error":"invalid_grant"}"#, status: 400))
        let authentication = authentication(server, StubTokenStorage(Self.saved))
        let session = try #require(session(authentication))
        _ = try? await session.renewedAccessToken(replacing: "a")
        #expect(isLoggedOut(authentication, isExpired: true))
    }

    @Test(
        "ログアウトすると、トークンを消す。サーバーでもうログアウトしていても同じ",
        arguments: [
            StubSession.Reply.json(#"{"data":{"logout":{"__typename":"LogoutPayload","isCurrent":true}}}"#),
            .json(#"{"error":"invalid_grant"}"#, status: 400),
        ])
    func logOut(reply: StubSession.Reply) async throws {
        // 2 つ目は、GraphQL が 401 になり、トークンも作り直せないとき
        let server = StubSession { request in
            if case .json(_, 400) = reply, request.url?.path() == "/api/app/graphql" {
                return .json("", status: 401)
            }
            return reply
        }
        let storage = StubTokenStorage(Self.saved)
        let authentication = authentication(server, storage)
        let session = try #require(session(authentication))
        let client = GraphqlClient(server: .development, session: server, accessTokens: session)
        try await authentication.logOut(session, using: client)
        #expect(isLoggedOut(authentication, isExpired: false) && storage.tokens == nil)
    }

    @Test("サーバーに伝えられなければ、ログインしたままにする")
    func logOutFailure() async throws {
        let server = StubSession(.failure(URLError(.notConnectedToInternet)))
        let storage = StubTokenStorage(Self.saved)
        let authentication = authentication(server, storage)
        let session = try #require(session(authentication))
        let client = GraphqlClient(server: .development, session: server, accessTokens: session)
        await #expect(throws: RequestError.network) { try await authentication.logOut(session, using: client) }
        #expect(self.session(authentication) === session && storage.tokens == Self.saved)
    }

    private func authentication(_ storage: StubTokenStorage) -> Authentication {
        authentication(StubSession(Self.issued), storage)
    }
}

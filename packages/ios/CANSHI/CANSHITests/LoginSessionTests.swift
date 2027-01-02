import Foundation
import Testing

@testable import CANSHI

@MainActor
struct LoginSessionTests {
    private nonisolated static let renewed = StubSession.Reply.json(
        #"{"access_token":"new","token_type":"Bearer","expires_in":86400,"refresh_token":"new-refresh"}"#)
    private static let invalidGrant = StubSession.Reply.json(#"{"error":"invalid_grant"}"#, status: 400)

    private final class Expirations {
        var count = 0
    }

    private let storage = StubTokenStorage()
    private let expirations = Expirations()

    private func loginSession(_ server: StubSession, expiresIn: TimeInterval = 3600) -> LoginSession {
        let tokens = AuthTokens(
            accessToken: "old", refreshToken: "old+refresh", expiresAt: .now.addingTimeInterval(expiresIn))
        storage.save(tokens)
        let api = AppAPI(server: .development, userAgent: "CANSHI/1.2.3", send: server.data)
        return LoginSession(tokens: tokens, api: api, storage: storage) { [expirations] _ in
            expirations.count += 1
        }
    }

    @Test("切れていなければ、そのまま使う")
    func validToken() async throws {
        let server = StubSession(Self.renewed)
        #expect(try await loginSession(server).accessToken() == "old")
        #expect(server.requests.isEmpty)
    }

    @Test("切れていたら作り直し、2 つとも保存する")
    func renew() async throws {
        let server = StubSession(Self.renewed)
        let session = loginSession(server, expiresIn: -1)
        #expect(try await session.accessToken() == "new")
        #expect(storage.tokens?.accessToken == "new")
        #expect(storage.tokens?.refreshToken == "new-refresh")
        let request = try #require(server.requests.first)
        #expect(request.url?.absoluteString == "http://localhost:3000/api/app/login/token")
        #expect(request.value(forHTTPHeaderField: "User-Agent") == "CANSHI/1.2.3")
        let body = String(decoding: try #require(request.httpBody), as: UTF8.self)
        #expect(Set(body.split(separator: "&")) == ["grant_type=refresh_token", "refresh_token=old%2Brefresh"])
    }

    @Test("同時にいくつも頼まれても、作り直すのは 1 回だけ")
    func renewOnce() async throws {
        let server = StubSession(Self.renewed, Self.invalidGrant)
        let session = loginSession(server, expiresIn: -1)
        let tasks = (0..<20).map { _ in Task { try await session.accessToken() } }
        for task in tasks {
            #expect(try await task.value == "new")
        }
        // 前のトークンで断られた応答が、作り直した後に届いたとき
        #expect(try await session.renewedAccessToken(replacing: "old") == "new")
        #expect(server.requests.count == 1)
    }

    @Test("頼んだ側が取り消しても、作り直しは最後まで終わらせる")
    func cancellation() async throws {
        let session = loginSession(StubSession(Self.renewed), expiresIn: -1)
        let task = Task { try await session.accessToken() }
        await Task.yield()
        task.cancel()
        _ = try? await task.value
        #expect(storage.tokens?.accessToken == "new")
    }

    @Test("応答を受け取れなければ、もう一度だけ送る")
    func retry() async throws {
        let server = StubSession(.failure(URLError(.networkConnectionLost)), Self.renewed)
        #expect(try await loginSession(server, expiresIn: -1).accessToken() == "new")
        #expect(server.requests.count == 2)
    }

    @Test("通信やサーバーの不具合では、ログアウトにしない")
    func temporaryFailure() async throws {
        let limited = #"{"error":"rate_limited","error_description":"待ってください"}"#
        let server = StubSession(
            .json("", status: 503), .json(limited, status: 429), .failure(URLError(.timedOut)),
            .failure(URLError(.timedOut)), Self.renewed)
        let session = loginSession(server, expiresIn: -1)
        for error in [RequestError.server, RequestError(kind: .rateLimited, message: "待ってください"), .network] {
            await #expect(throws: error) { try await session.accessToken() }
        }
        #expect(storage.tokens?.accessToken == "old")
        #expect(expirations.count == 0)
        #expect(try await session.accessToken() == "new")
    }

    @Test("もう使えないトークンなら、消して、ログインし直しにする")
    func expired() async {
        let server = StubSession(Self.invalidGrant)
        let session = loginSession(server, expiresIn: -1)
        for _ in 0..<2 {
            await #expect(throws: RequestError.loginExpired) { try await session.accessToken() }
        }
        #expect(storage.tokens == nil)
        #expect(expirations.count == 1)
        #expect(server.requests.count == 1)
    }

    @Test("作り直しているあいだにログアウトしたら、新しいトークンを残さない")
    func endWhileRenewing() async {
        let session = loginSession(StubSession(Self.renewed), expiresIn: -1)
        let task = Task { try await session.accessToken() }
        await Task.yield()
        session.end()
        await #expect(throws: RequestError.loginExpired) { try await task.value }
        #expect(storage.tokens == nil)
        #expect(expirations.count == 0)
    }
}

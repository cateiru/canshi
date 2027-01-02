import Apollo
import Foundation
import Synchronization
import Testing

@testable import CANSHI

/// サーバーの代わりに応答を返す
final class StubSession: ApolloURLSession {
    enum Reply {
        case json(String, status: Int = 200)
        case failure(any Error)
    }

    private let received = Mutex<[URLRequest]>([])
    private let reply: @Sendable (URLRequest) -> Reply

    /// リクエストを見て、応答を決める
    init(reply: @escaping @Sendable (URLRequest) -> Reply) {
        self.reply = reply
    }

    /// 決めた応答を順に返す。最後の応答は、何度でも返す
    convenience init(_ replies: Reply...) {
        let remaining = Mutex(replies)
        self.init { _ in remaining.withLock { $0.count > 1 ? $0.removeFirst() : $0[0] } }
    }

    var requests: [URLRequest] { received.withLock { $0 } }

    func chunks(for request: URLRequest) async throws -> (any AsyncChunkSequence, URLResponse) {
        let (body, response) = try await data(for: request)
        return (SingleChunk(data: body), response)
    }

    func data(for request: URLRequest) async throws -> (Data, URLResponse) {
        received.withLock { $0.append(request) }
        // ほかの通信と重なるよう、少し待ってから返す
        try await Task.sleep(for: .milliseconds(5))
        switch reply(request) {
        case .failure(let error):
            throw error
        case .json(let body, let status):
            let url = try #require(request.url)
            let response = try #require(
                HTTPURLResponse(
                    url: url, statusCode: status, httpVersion: nil,
                    headerFields: ["Content-Type": "application/json"]))
            return (Data(body.utf8), response)
        }
    }
}

private struct SingleChunk: AsyncChunkSequence {
    let data: Data

    struct AsyncIterator: AsyncIteratorProtocol {
        var data: Data?

        mutating func next() async throws -> Data? {
            defer { data = nil }
            return data
        }
    }

    func makeAsyncIterator() -> AsyncIterator { AsyncIterator(data: data) }
}

/// いつも同じアクセストークンを返す
final class StubAccessTokens: AccessTokenSource {
    func accessToken() async throws -> String { "token" }
    func renewedAccessToken(replacing oldToken: String) async throws -> String { throw RequestError.loginExpired }
}

import Apollo
import Foundation
import Synchronization
import Testing

/// サーバーの代わりに、決めた応答を順に返す。最後の応答は、何度でも返す
final class StubSession: ApolloURLSession {
    enum Reply {
        case json(String, status: Int = 200)
        case failure(any Error)
    }

    private struct State {
        var replies: [Reply]
        var requests: [URLRequest] = []
    }

    private let state: Mutex<State>

    init(_ replies: Reply...) {
        state = Mutex(State(replies: replies))
    }

    var requests: [URLRequest] { state.withLock { $0.requests } }

    func chunks(for request: URLRequest) async throws -> (any AsyncChunkSequence, URLResponse) {
        let reply = state.withLock { state in
            state.requests.append(request)
            return state.replies.count > 1 ? state.replies.removeFirst() : state.replies[0]
        }
        switch reply {
        case .failure(let error):
            throw error
        case .json(let body, let status):
            let url = try #require(request.url)
            let response = try #require(
                HTTPURLResponse(
                    url: url, statusCode: status, httpVersion: nil,
                    headerFields: ["Content-Type": "application/json"]))
            return (SingleChunk(data: Data(body.utf8)), response)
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

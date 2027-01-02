import Synchronization

@testable import CANSHI

/// キーチェーンの代わりに、メモリーに残す
final class StubTokenStorage: TokenStorage {
    struct LockedError: Error {}

    private struct State {
        var tokens: AuthTokens?
        var isLocked: Bool
    }

    private let state: Mutex<State>

    init(_ tokens: AuthTokens? = nil, isLocked: Bool = false) {
        state = Mutex(State(tokens: tokens, isLocked: isLocked))
    }

    var tokens: AuthTokens? { state.withLock { $0.tokens } }

    func unlock() {
        state.withLock { $0.isLocked = false }
    }

    func load() throws -> AuthTokens? {
        try state.withLock {
            if $0.isLocked { throw LockedError() }
            return $0.tokens
        }
    }

    func save(_ tokens: AuthTokens) {
        state.withLock { $0.tokens = tokens }
    }

    func delete() {
        state.withLock { $0.tokens = nil }
    }
}

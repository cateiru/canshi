import Foundation
import os

/// ログインしているか。アプリに 1 つだけ作る
@Observable
final class Authentication {
    enum State {
        /// 端末に残したトークンを、まだ読めていない
        case unknown
        /// `isExpired` は、ログインが切れて、し直しが要るとき
        case loggedOut(isExpired: Bool)
        case loggedIn(LoginSession)
    }

    private(set) var state = State.unknown

    private let api: AppAPI
    private let storage: any TokenStorage

    init(api: AppAPI, storage: any TokenStorage) {
        self.api = api
        self.storage = storage
        // iOS は、端末のロックを解除する前にもアプリを用意しておくことがある。読めなくても、ログアウトにはしない
        if let state = try? savedState() { self.state = state }
    }

    /// 起動したときにトークンを読めていなければ、読み直す。ロックが解除されている、画面が見えたときに呼ぶ
    func restore() {
        guard case .unknown = state else { return }
        state = (try? savedState()) ?? .loggedOut(isExpired: false)
    }

    /// ログインする。やめたときは `CancellationError`、できなかったときは `RequestError` を投げる
    /// - Parameter authenticate: 端末のブラウザで URL を開き、戻ってきた URL を返す
    func logIn(authenticate: (URL) async throws -> URL) async throws {
        let request = LoginRequest()
        let code = try request.code(from: await authenticate(request.url(server: api.server)))
        let tokens: AuthTokens
        do {
            tokens = try await api.exchangeCode(code, for: request)
        } catch let error as RequestError where error == .loginExpired {
            throw RequestError.loginFailed
        }
        do {
            try storage.save(tokens)
        } catch {
            Logger(subsystem: "app.canshi", category: "login").error("トークンを保存できませんでした：\(error)")
        }
        state = .loggedIn(session(tokens))
    }

    /// この端末をログアウトする。サーバーに伝えられなければ、ログインしたまま `RequestError` を投げる
    func logOut(_ session: LoginSession, using client: GraphqlClient) async throws {
        do {
            _ = try await client.perform(CanshiAPI.LogoutMutation(), reloadsAfterward: false)
        } catch let error as RequestError where error.kind == .unauthenticated {
            // サーバーでは、もうログアウトしている
        }
        session.end()
        finish(session, isExpired: false)
    }

    private func savedState() throws -> State {
        guard let tokens = try storage.load() else { return .loggedOut(isExpired: false) }
        return .loggedIn(session(tokens))
    }

    private func session(_ tokens: AuthTokens) -> LoginSession {
        LoginSession(tokens: tokens, api: api, storage: storage) { [weak self] in
            self?.finish($0, isExpired: true)
        }
    }

    private func finish(_ session: LoginSession, isExpired: Bool) {
        // もう別のログインになっていれば、そのままにする
        if case .loggedIn(let current) = state, current !== session { return }
        state = .loggedOut(isExpired: isExpired)
    }
}

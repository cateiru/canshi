import UIKit
import os

/// 1 回のログイン。トークンを持ち、切れたら作り直す。ログインし直すと、別の `LoginSession` になる。
///
/// 作り直すと前のトークンは使えなくなり、前のものを 5 分を過ぎてから送るとログアウトになる。そのため、同時に
/// 作り直すのは 1 つだけにし、新しい 2 つを保存してから使う
final class LoginSession: AccessTokenSource {
    private static let logger = Logger(subsystem: "app.canshi", category: "login")
    /// 送っているあいだに切れないよう、期限より少し早く作り直す
    private static let leeway: TimeInterval = 60

    private let api: AppAPI
    private let storage: any TokenStorage
    /// ログインが終わっていれば nil
    private var tokens: AuthTokens?
    private var renewal: Task<String, any Error>?
    private let onExpire: (LoginSession) -> Void

    /// - Parameter onExpire: トークンを作り直せず、ログインし直しが要るときに 1 回だけ呼ぶ
    init(
        tokens: AuthTokens, api: AppAPI, storage: any TokenStorage,
        onExpire: @escaping (LoginSession) -> Void
    ) {
        self.tokens = tokens
        self.api = api
        self.storage = storage
        self.onExpire = onExpire
    }

    func accessToken() async throws -> String {
        guard let tokens else { throw RequestError.loginExpired }
        if tokens.expiresAt.timeIntervalSinceNow > Self.leeway { return tokens.accessToken }
        return try await renewedAccessToken(replacing: tokens.accessToken)
    }

    func renewedAccessToken(replacing oldToken: String) async throws -> String {
        guard let tokens else { throw RequestError.loginExpired }
        // 断られた応答を待つあいだに、ほかの通信がもう作り直していた
        if tokens.accessToken != oldToken { return tokens.accessToken }
        if let renewal { return try await renewal.value }
        // 呼んだ画面が消えても途中でやめないよう、別の Task で動かす
        let task = Task {
            defer { renewal = nil }
            return try await withBackgroundTime { try await self.renew(tokens.refreshToken) }
        }
        renewal = task
        return try await task.value
    }

    /// 端末からトークンを消す。サーバーのログインは終わらせない
    func end() {
        guard tokens != nil else { return }
        tokens = nil
        do {
            try storage.delete()
        } catch {
            Self.logger.error("トークンを消せませんでした：\(error)")
        }
    }

    private func renew(_ refreshToken: String) async throws -> String {
        do {
            let renewed = try await refresh(refreshToken)
            // 待つあいだに、ログアウトしていた
            guard tokens != nil else { throw RequestError.loginExpired }
            tokens = renewed
            save(renewed)
            return renewed.accessToken
        } catch let error as RequestError where error == .loginExpired {
            if tokens != nil {
                end()
                onExpire(self)
            }
            throw error
        }
    }

    private func refresh(_ refreshToken: String) async throws -> AuthTokens {
        do {
            return try await api.refresh(refreshToken)
        } catch let error as RequestError where error == .network {
            // 応答だけを受け取れなかったのなら、サーバーではもう作り直されている。前のものを送れる 5 分のうちに
            // 受け取れるよう、すぐにもう一度だけ送る
            return try await api.refresh(refreshToken)
        }
    }

    private func save(_ tokens: AuthTokens) {
        do {
            try storage.save(tokens)
        } catch {
            // アプリを終えるまでは、持っているもので使い続けられる
            Self.logger.error("トークンを保存できませんでした：\(error)")
        }
    }
}

/// アプリが裏に回っても、`body` が終わるまで少しのあいだ動かし続ける
private func withBackgroundTime<Result>(_ body: () async throws -> Result) async rethrows -> Result {
    let time = BackgroundTime()
    defer { time.end() }
    return try await body()
}

private final class BackgroundTime {
    private var id = UIBackgroundTaskIdentifier.invalid

    init() {
        id = UIApplication.shared.beginBackgroundTask(withName: "トークンの作り直し") { [weak self] in self?.end() }
    }

    func end() {
        guard id != .invalid else { return }
        UIApplication.shared.endBackgroundTask(id)
        id = .invalid
    }
}

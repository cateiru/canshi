import Foundation

/// ログインで受け取る 2 つのトークン。作り直すと両方とも変わるため、必ず一緒に保存する
nonisolated struct AuthTokens: Codable, Equatable {
    let accessToken: String
    let refreshToken: String
    /// `accessToken` の期限。`refreshToken` の期限はサーバーだけが知っている
    let expiresAt: Date
}

import CryptoKit
import Foundation

/// 1 回のログイン。端末のブラウザで開く URL を作り、戻ってきた URL からコードを取り出す。
///
/// 引数は OAuth 2.0 と PKCE に合わせてある（`src/domain/auth/appLogin.ts`）
nonisolated struct LoginRequest {
    static let callbackScheme = "app.canshi"
    static let redirectURI = "\(callbackScheme):/login/callback"

    /// コードを横取りされても使えないようにするための値。交換するときにだけ送る
    let codeVerifier: String
    /// 自分が始めたログインの戻りかを確かめるための値
    let state: String

    init(codeVerifier: String = Self.randomString(), state: String = Self.randomString()) {
        self.codeVerifier = codeVerifier
        self.state = state
    }

    func url(server: ServerConfiguration) -> URL {
        server.baseURL.appending(path: "login/app").appending(queryItems: [
            URLQueryItem(name: "redirect_uri", value: Self.redirectURI),
            URLQueryItem(name: "code_challenge", value: codeChallenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "state", value: state),
        ])
    }

    var codeChallenge: String {
        Data(SHA256.hash(data: Data(codeVerifier.utf8))).base64URLEncodedString()
    }

    /// 戻ってきた URL のコード。ログインをやめた・断られたときと、自分が始めたログインの戻りでないときは投げる
    func code(from callback: URL) throws -> String {
        let components = URLComponents(url: callback, resolvingAgainstBaseURL: false)
        func value(_ name: String) -> String? {
            components?.queryItems?.first { $0.name == name }?.value
        }
        guard components?.scheme == Self.callbackScheme, components?.path == "/login/callback",
            value("state") == state, let code = value("code")
        else { throw RequestError.loginFailed }
        return code
    }

    private static func randomString() -> String {
        // SystemRandomNumberGenerator は、暗号に使える乱数を返す
        Data((0..<32).map { _ in UInt8.random(in: .min ... .max) }).base64URLEncodedString()
    }
}

nonisolated extension Data {
    fileprivate func base64URLEncodedString() -> String {
        base64EncodedString()
            .replacing("+", with: "-")
            .replacing("/", with: "_")
            .replacing("=", with: "")
    }
}

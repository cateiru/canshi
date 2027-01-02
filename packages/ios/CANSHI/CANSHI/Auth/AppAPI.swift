import Foundation

/// GraphQL ではない、アプリ用の API（ログインのトークンと、対応する版）。失敗は `RequestError`、取り消しは
/// `CancellationError` にして投げる
nonisolated struct AppAPI: Sendable {
    typealias Send = @Sendable (URLRequest) async throws -> (Data, URLResponse)

    let server: ServerConfiguration
    private let userAgent: String
    private let send: Send

    @MainActor
    init(
        server: ServerConfiguration = .current, userAgent: String? = nil,
        send: @escaping Send = { try await URLSession.api.data(for: $0) }
    ) {
        self.server = server
        self.userAgent = userAgent ?? AppUserAgent.current
        self.send = send
    }

    /// ログインで受け取ったコードを、トークンと交換する
    func exchangeCode(_ code: String, for request: LoginRequest) async throws -> AuthTokens {
        try await tokens([
            "grant_type": "authorization_code", "code": code, "code_verifier": request.codeVerifier,
            "redirect_uri": LoginRequest.redirectURI,
        ])
    }

    /// 2 つのトークンを作り直す。もう使えなければ `RequestError.loginExpired` を投げる
    func refresh(_ refreshToken: String) async throws -> AuthTokens {
        try await tokens(["grant_type": "refresh_token", "refresh_token": refreshToken])
    }

    /// サーバーが対応する、最低のアプリの版
    func minimumVersion() async throws -> AppVersion {
        let (body, status) = try await data(for: URLRequest(url: server.compatibilityURL))
        guard status == 200, let response = try? JSONDecoder().decode(CompatibilityResponse.self, from: body),
            let version = AppVersion(response.minimumVersion.ios)
        else { throw RequestError.server }
        return version
    }

    private func tokens(_ form: [String: String]) async throws -> AuthTokens {
        var request = URLRequest(url: server.tokenURL)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        request.httpBody = Self.encoded(form)
        let sentAt = Date.now
        let (body, status) = try await data(for: request)

        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        if status == 200, let response = try? decoder.decode(TokenResponse.self, from: body) {
            return AuthTokens(
                accessToken: response.accessToken, refreshToken: response.refreshToken,
                expiresAt: sentAt.addingTimeInterval(response.expiresIn))
        }
        let error = try? decoder.decode(TokenError.self, from: body)
        if status == 400, error?.error == "invalid_grant" { throw RequestError.loginExpired }
        if status == 429, let message = error?.errorDescription {
            throw RequestError(kind: .rateLimited, message: message)
        }
        throw RequestError.server
    }

    private func data(for request: URLRequest) async throws -> (Data, Int) {
        var request = request
        request.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        do {
            let (body, response) = try await send(request)
            return (body, (response as? HTTPURLResponse)?.statusCode ?? 0)
        } catch {
            throw RequestError.converting(error)
        }
    }

    private static func encoded(_ form: [String: String]) -> Data {
        let unreserved = CharacterSet(
            charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
        let pairs = form.map { "\($0)=\($1.addingPercentEncoding(withAllowedCharacters: unreserved) ?? "")" }
        return Data(pairs.joined(separator: "&").utf8)
    }

    private struct TokenResponse: Decodable {
        let accessToken: String
        let refreshToken: String
        let expiresIn: TimeInterval
    }

    private struct TokenError: Decodable {
        let error: String
        let errorDescription: String?
    }

    private struct CompatibilityResponse: Decodable {
        struct MinimumVersion: Decodable {
            let ios: String
        }
        let minimumVersion: MinimumVersion
    }
}

nonisolated extension ServerConfiguration {
    fileprivate var tokenURL: URL { baseURL.appending(path: "api/app/login/token") }
    fileprivate var compatibilityURL: URL { baseURL.appending(path: "api/app/compatibility") }
}

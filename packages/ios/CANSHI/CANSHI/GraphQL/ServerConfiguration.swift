import Foundation

/// 接続先のサーバー。リリースビルドは必ず本番、デバッグビルドは手元の開発サーバーにつなぐ。
///
/// デバッグビルドの接続先は、環境変数 `CANSHI_SERVER_URL` で変えられる（実機から手元の Mac につなぐときなど）
nonisolated struct ServerConfiguration: Equatable {
    static let production = ServerConfiguration(baseURL: url("https://canshi.app"))
    static let development = ServerConfiguration(baseURL: url("http://localhost:3000"))

    static var current: ServerConfiguration {
        #if DEBUG
            debug(environment: ProcessInfo.processInfo.environment)
        #else
            production
        #endif
    }

    let baseURL: URL

    var graphqlURL: URL { baseURL.appending(path: "api/app/graphql") }

    #if DEBUG
        static func debug(environment: [String: String]) -> ServerConfiguration {
            guard let value = environment["CANSHI_SERVER_URL"], !value.isEmpty else { return development }
            // 書き間違えたまま別のサーバーにつながないよう、止める
            return ServerConfiguration(baseURL: url(value))
        }
    #endif

    private static func url(_ string: String) -> URL {
        guard let url = URL(string: string), url.scheme == "https" || url.scheme == "http", url.host() != nil else {
            preconditionFailure("接続先の URL が正しくありません：\(string)")
        }
        return url
    }
}

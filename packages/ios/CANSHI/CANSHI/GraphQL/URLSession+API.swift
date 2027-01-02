import Foundation

nonisolated extension URLSession {
    /// ログインは `Authorization` で送るため、Cookie は使わない。利用者のデータを端末に残さないよう、応答も保存しない
    static let api: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.urlCache = nil
        return URLSession(configuration: configuration)
    }()
}

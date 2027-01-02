import Apollo
import Foundation

/// サーバーとの通信の失敗。`kind` で画面の動きを分け、`message` は画面にそのまま出せる
nonisolated struct RequestError: Error, Equatable {
    enum Kind: Equatable {
        /// 存在しないか、参照できない。サーバーは 2 つを区別しない
        case notFound
        /// 入力のエラー。項目ごとの文言は `fieldErrors` に入る
        case invalidInput
        /// ログインしていないか、ログインが切れた
        case unauthenticated
        /// 参照はできるが、その操作はできない
        case forbidden
        /// 今の状態と合わない。読み直してからやり直す
        case conflict
        /// 短い時間に操作が集中している
        case rateLimited
        /// サーバーから応答を受け取れなかった。書き込みは、届いていることもある
        case network
        /// サーバーの不具合と、上のどれでもないもの
        case server
    }

    let kind: Kind
    let message: String
    /// 項目の名前ごとの文言。明細の項目は `items.0.givenAmountG` のような名前になる
    var fieldErrors: [String: [String]] = [:]
}

nonisolated extension RequestError {
    static let network = RequestError(
        kind: .network, message: String(localized: "通信できませんでした。電波の状態を確かめて、もう一度お試しください"))
    static let server = RequestError(
        kind: .server, message: String(localized: "サーバーでエラーが発生しました。時間をおいて、もう一度お試しください"))

    /// ログインが終わっていて、し直しが要る
    static let loginExpired = RequestError(
        kind: .unauthenticated, message: String(localized: "ログインの期限が切れました。もう一度ログインしてください"))
    /// ブラウザでのログインが、最後まで終わらなかった
    static let loginFailed = RequestError(
        kind: .unauthenticated, message: String(localized: "ログインできませんでした。もう一度お試しください"))

    /// GraphQL の応答の `errors` から作る。一部の項目だけのエラーでも、全体の失敗として扱う
    init?(graphqlErrors: [GraphQLError]?) {
        guard let error = graphqlErrors?.first else { return nil }
        self.init(
            code: error.extensions?["code"] as? String, message: error.message,
            fieldErrors: error.extensions?["fieldErrors"] as? [String: [String]])
    }

    /// 通信の途中で投げられたものを、画面で扱う形にする。取り消しは失敗ではないため、`CancellationError` にする
    static func converting(_ error: any Error) -> any Error {
        switch error {
        case is RequestError, is CancellationError:
            error
        case let error as URLError:
            error.code == .cancelled ? CancellationError() : network
        case let error as ResponseCodeInterceptor.ResponseCodeError:
            // ログインの確認やレート制限で断られると、HTTP のステータスも 400 番台になる。本文は GraphQL のエラーと同じ形
            Self(responseBody: error.chunk) ?? server
        default:
            server
        }
    }

    private init?(responseBody: Data) {
        guard let body = try? JSONDecoder().decode(ErrorBody.self, from: responseBody), let error = body.errors.first
        else { return nil }
        self.init(
            code: error.extensions?.code, message: error.message, fieldErrors: error.extensions?.fieldErrors)
    }

    private init(code: String?, message: String?, fieldErrors: [String: [String]]?) {
        let kind = Kind(code: code)
        // サーバーの不具合やクエリの誤りの文言は、利用者に向けたものとは限らないため使わない
        guard kind != .server, let message else {
            self = .server
            return
        }
        self.init(kind: kind, message: message, fieldErrors: fieldErrors ?? [:])
    }

    private struct ErrorBody: Decodable {
        struct Entry: Decodable {
            struct Extensions: Decodable {
                let code: String?
                let fieldErrors: [String: [String]]?
            }
            let message: String
            let extensions: Extensions?
        }
        let errors: [Entry]
    }
}

nonisolated extension RequestError.Kind {
    /// サーバーの `extensions.code`（`src/presentation/graphql/errors.ts`）から作る。知らないものは `server` にする
    init(code: String?) {
        self =
            switch code {
            case "NOT_FOUND": .notFound
            case "BAD_USER_INPUT": .invalidInput
            case "UNAUTHENTICATED": .unauthenticated
            case "FORBIDDEN": .forbidden
            case "CONFLICT": .conflict
            case "RATE_LIMITED": .rateLimited
            default: .server
            }
    }
}

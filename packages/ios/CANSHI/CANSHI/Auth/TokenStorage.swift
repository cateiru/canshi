import Foundation
import Security

/// トークンを端末に残す場所
nonisolated protocol TokenStorage: Sendable {
    /// 保存したトークン。なければ nil。端末を起動してから一度もロックを解除していないときなど、読めないときは投げる
    func load() throws -> AuthTokens?
    func save(_ tokens: AuthTokens) throws
    func delete() throws
}

/// キーチェーンに、接続先のサーバーごとに 1 つずつ保存する。
///
/// 画面をロックしたまま動く処理からも読めるようにし、ほかの端末には移さない。バックアップから戻した端末と
/// 2 台で同じトークンを使うと、サーバーが盗まれたものとみなしてログアウトさせるため
nonisolated struct KeychainTokenStorage: TokenStorage {
    struct KeychainError: Error {
        let status: OSStatus
    }

    private let service: String
    private let account: String

    init(service: String = "app.canshi.login", server: ServerConfiguration) {
        self.service = service
        account = server.baseURL.absoluteString
    }

    func load() throws -> AuthTokens? {
        var query = item
        query[kSecReturnData] = true
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        try check(status)
        // 読めない形のものは使い道がないため、ログインしていないものとして扱う
        return (result as? Data).flatMap { try? JSONDecoder().decode(AuthTokens.self, from: $0) }
    }

    func save(_ tokens: AuthTokens) throws {
        let attributes: [CFString: Any] = [
            kSecValueData: try JSONEncoder().encode(tokens),
            kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        let status = SecItemUpdate(item as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            try check(SecItemAdd(item.merging(attributes) { $1 } as CFDictionary, nil))
        } else {
            try check(status)
        }
    }

    func delete() throws {
        let status = SecItemDelete(item as CFDictionary)
        if status != errSecItemNotFound { try check(status) }
    }

    private var item: [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: account]
    }

    private func check(_ status: OSStatus) throws {
        guard status == errSecSuccess else { throw KeychainError(status: status) }
    }
}

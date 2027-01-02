import Foundation
import Testing

@testable import CANSHI

struct KeychainTokenStorageTests {
    @Test("保存・上書き・削除ができ、接続先ごとに分かれている")
    func keychain() throws {
        let service = "app.canshi.tests.\(UUID())"
        let storage = KeychainTokenStorage(service: service, server: .production)
        defer { try? storage.delete() }
        #expect(try storage.load() == nil)
        for token in ["a", "b"] {
            let tokens = AuthTokens(accessToken: token, refreshToken: "r", expiresAt: .now)
            try storage.save(tokens)
            #expect(try storage.load() == tokens)
        }
        #expect(try KeychainTokenStorage(service: service, server: .development).load() == nil)
        try storage.delete()
        try storage.delete()
        #expect(try storage.load() == nil)
    }
}

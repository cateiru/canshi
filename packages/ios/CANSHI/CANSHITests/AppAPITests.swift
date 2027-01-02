import Foundation
import Testing

@testable import CANSHI

@MainActor
struct AppAPITests {
    @Test("版を数字として比べる")
    func compare() throws {
        #expect(try #require(AppVersion("1.9.0")) < #require(AppVersion("1.10.0")))
        #expect(AppVersion("1.0") == AppVersion("1.0.0"))
        #expect(AppVersion("") == nil && AppVersion("1.x.0") == nil && AppVersion("1.2.3.4") == nil)
        #expect(AppVersion.current != nil)
    }

    @Test("対応する最低の版を読む")
    func minimumVersion() async throws {
        let server = StubSession(.json(#"{"minimumVersion":{"ios":"1.2.0","android":"2.0.0"}}"#))
        let api = AppAPI(server: .development, userAgent: "CANSHI/1.2.3", send: server.data)
        #expect(try await api.minimumVersion() == AppVersion("1.2.0"))
        #expect(server.requests.first?.url?.absoluteString == "http://localhost:3000/api/app/compatibility")
    }
}

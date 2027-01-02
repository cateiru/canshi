import Testing
import UIKit

@testable import CANSHI

@MainActor
struct ServerConfigurationTests {
    @Test("デバッグビルドは、指定がなければ手元の開発サーバーにつなぐ")
    func defaultServer() {
        #expect(ServerConfiguration.debug(environment: [:]) == .development)
    }

    @Test("デバッグビルドの接続先は、環境変数で変えられる")
    func customServer() {
        let server = ServerConfiguration.debug(environment: ["CANSHI_SERVER_URL": "http://192.0.2.1:3000"])
        #expect(server.graphqlURL.absoluteString == "http://192.0.2.1:3000/api/app/graphql")
    }

    @Test("User-Agent は CANSHI/1.2.3 (iPhone; iOS 27.3) の形")
    func userAgent() {
        let userAgent = AppUserAgent.make(
            version: "1.2.3", model: "iPhone", systemName: "iOS", systemVersion: "27.3")
        #expect(userAgent == "CANSHI/1.2.3 (iPhone; iOS 27.3)")
        #expect(AppUserAgent.current.wholeMatch(of: /CANSHI\/\d+\.\d+\.\d+ \((iPhone|iPad); \w+ [\d.]+\)/) != nil)
    }
}

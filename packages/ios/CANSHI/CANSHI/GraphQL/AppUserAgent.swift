import UIKit

/// サーバーに送る User-Agent。`CANSHI/1.2.3 (iPhone; iOS 27.3)` の形で、サーバーはアプリの版と端末の種類を読む。
/// GraphQL のほか、ログインや写真の送信でも同じものを送る
enum AppUserAgent {
    static var current: String {
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String
        let device = UIDevice.current
        return make(
            version: version ?? "0.0.0", model: device.model,
            systemName: device.systemName, systemVersion: device.systemVersion)
    }

    static func make(version: String, model: String, systemName: String, systemVersion: String) -> String {
        "CANSHI/\(version) (\(model); \(systemName) \(systemVersion))"
    }
}

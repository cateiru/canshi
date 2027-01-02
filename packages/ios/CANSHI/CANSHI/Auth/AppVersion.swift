import Foundation

/// `1.2.3` の形の、アプリの版
nonisolated struct AppVersion: Comparable {
    private let numbers: [Int]

    /// 数字を `.` でつないだものでなければ nil。足りないところは 0 とみなす
    init?(_ string: String) {
        let parts = string.split(separator: ".", omittingEmptySubsequences: false).map { Int($0) }
        let numbers = parts.compactMap(\.self)
        guard numbers.count == parts.count, numbers.count <= 3 else { return nil }
        self.numbers = numbers + Array(repeating: 0, count: 3 - numbers.count)
    }

    static var current: AppVersion? {
        (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String).flatMap(Self.init)
    }

    static func < (lhs: AppVersion, rhs: AppVersion) -> Bool {
        lhs.numbers.lexicographicallyPrecedes(rhs.numbers)
    }
}

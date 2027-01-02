//
//  BundleTests.swift
//  CANSHITests
//
//  Created by Cateiru on 2027/01/02.
//

import Foundation
import Testing

/// プロジェクトの設定のうち、気づかずに変わると困るものを確かめる
struct BundleTests {
    @Test("アプリの ID は app.canshi.CANSHI")
    func bundleIdentifier() {
        // テストはアプリの中で動くため、Bundle.main はアプリ本体を指す
        #expect(Bundle.main.bundleIdentifier == "app.canshi.CANSHI")
    }

    @Test("開発の言語は日本語")
    func developmentLocalization() {
        #expect(Bundle.main.developmentLocalization == "ja")
    }
}

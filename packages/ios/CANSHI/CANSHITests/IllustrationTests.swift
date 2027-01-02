import SwiftUI
import Testing

@testable import CANSHI

@MainActor
struct IllustrationTests {
    @Test("すべてのアイコンの形を読めて、24×24 に収まる", arguments: Illustration.allCases)
    func layers(illustration: Illustration) throws {
        #expect(!illustration.layers.isEmpty)
        for layer in illustration.layers {
            let data =
                switch layer {
                case .base(_, let data, _), .cover(_, let data), .solid(_, let data), .line(_, let data, _, _): data
                }
            let path = try #require(Path(illustrationData: data))
            #expect(!path.isEmpty)
            #expect(CGRect(x: 0, y: 0, width: 24, height: 24).contains(path.boundingRect))
        }
    }

    @Test("読めないパスは nil にする", arguments: ["M 1", "L a b", "Q 1 2 3 4", "C 1 2 3 4"])
    func invalidPath(data: String) {
        #expect(Path(illustrationData: data) == nil)
    }

    @Test("毛色が未設定なら、ライト・ダークとも既定の色")
    func defaultColors() {
        for isDark in [false, true] {
            let colors = IllustrationColors(coat: nil, isDark: isDark)
            #expect(colors.value(of: .coat) == IllustrationDefaults.coat)
            #expect(colors.value(of: .ear) == IllustrationDefaults.ear)
            #expect(colors.value(of: .outline) == IllustrationDefaults.outline)
            #expect(colors.value(of: .feature) == IllustrationDefaults.outline)
        }
    }

    @Test("黒系の毛色は、ライトで目・口を明るくし、耳の内側を塗らない")
    func darkCoatInLight() {
        let colors = IllustrationColors(coat: .black, isDark: false)
        #expect(colors.value(of: .coat) == CatCoat.black.palette.fill)
        #expect(colors.value(of: .feature) == CatCoat.black.palette.lightFeature)
        #expect(colors.value(of: .outline) == IllustrationDefaults.outline)
        #expect(colors.value(of: .ear) == nil)
    }

    @Test("ダークでは、輪郭と目・口を毛色ごとの色にする", arguments: CatCoat.allCases)
    func coatInDark(coat: CatCoat) {
        let colors = IllustrationColors(coat: coat, isDark: true)
        #expect(colors.value(of: .outline) == coat.palette.darkLine)
        #expect(colors.value(of: .feature) == coat.palette.darkLine)
        #expect(colors.value(of: .line) == IllustrationDefaults.darkLine)
    }
}

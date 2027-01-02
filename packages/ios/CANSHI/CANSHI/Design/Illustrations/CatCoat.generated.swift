// swift-format-ignore-file
// pnpm ios:illustrations で、Web の RecordIcons・CoatArt から作るファイル。手で直さない

import Foundation

/// 猫の毛色。値の名前は GraphQL の CatCoatColor と同じ
enum CatCoat: String, CaseIterable {
    case black = "BLACK"
    case brown = "BROWN"
    case silver = "SILVER"
    case red = "RED"
    case cream = "CREAM"
    case blue = "BLUE"
    case darkBrown = "DARK_BROWN"
    case tortoiseshell = "TORTOISESHELL"
    case blueCream = "BLUE_CREAM"
    case white = "WHITE"

    var label: LocalizedStringResource {
        switch self {
        case .black: "黒"
        case .brown: "ブラウン"
        case .silver: "シルバー"
        case .red: "茶"
        case .cream: "クリーム"
        case .blue: "グレー"
        case .darkBrown: "こげ茶"
        case .tortoiseshell: "黒と茶"
        case .blueCream: "グレーとクリーム"
        case .white: "白"
        }
    }

    var palette: CatCoatPalette {
        switch self {
        case .black: CatCoatPalette(fill: 0x4a4442, patch: nil, lightFeature: 0xbbbbbb, darkLine: 0x0e0e0e)
        case .brown: CatCoatPalette(fill: 0x9a7650, patch: nil, lightFeature: nil, darkLine: 0x4e2f03)
        case .silver: CatCoatPalette(fill: 0xcfcfcf, patch: nil, lightFeature: nil, darkLine: 0x656565)
        case .red: CatCoatPalette(fill: 0xe09a52, patch: nil, lightFeature: nil, darkLine: 0x7c4912)
        case .cream: CatCoatPalette(fill: 0xf0dbb4, patch: nil, lightFeature: nil, darkLine: 0x8d5417)
        case .blue: CatCoatPalette(fill: 0x8f98a5, patch: nil, lightFeature: nil, darkLine: 0x515151)
        case .darkBrown: CatCoatPalette(fill: 0x7d5640, patch: nil, lightFeature: 0x3c2c2c, darkLine: 0x241313)
        case .tortoiseshell: CatCoatPalette(fill: 0x4a4442, patch: 0xd47f3a, lightFeature: 0xffffff, darkLine: 0x4e3d3d)
        case .blueCream: CatCoatPalette(fill: 0x8f98a5, patch: 0xecd3a6, lightFeature: nil, darkLine: 0x525252)
        case .white: CatCoatPalette(fill: 0xf8f6f1, patch: nil, lightFeature: nil, darkLine: 0x585858)
        }
    }
}

/// 毛色によらないアイコンの色と形
enum IllustrationDefaults {
    /// 毛色が未設定のときの猫の塗り
    static let coat: UInt32 = 0xf5dfb7
    static let ear: UInt32 = 0xf4b0a3
    static let outline: UInt32 = 0x2e3142
    static let lightLine: UInt32 = 0x2e3142
    static let darkLine: UInt32 = 0xa6a9b8
    /// 2 色が混ざる毛色の斑。座標は 64×64
    static let coatPatch = "M 0 0 L 27 0 C 34 10 18 15 23 27 C 27 39 12 43 0 36 Z M 47 10 C 56 4 66 13 64 25 L 64 55 C 52 62 43 48 48 38 C 53 28 36 20 47 10 Z M 17 52 C 23 44 37 49 36 59 L 38 64 L 11 64 Z"
}

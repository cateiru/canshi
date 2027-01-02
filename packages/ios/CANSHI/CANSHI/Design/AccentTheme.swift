import SwiftUI

/// 見た目の設定で選ぶアクセントカラー。値の名前は Web の見た目の設定（`data-accent`）と同じ。
///
/// ライト・ダークとコントラストは iPhone の設定に従うため、色はアセット（`Assets.xcassets/Accent`）で出し分ける。
enum AccentTheme: String, CaseIterable, Identifiable {
    case orange
    case blue
    case green
    case pink
    case purple

    var id: Self { self }

    var label: LocalizedStringResource {
        switch self {
        case .orange: "オレンジ"
        case .blue: "ブルー"
        case .green: "グリーン"
        case .pink: "ピンク"
        case .purple: "パープル"
        }
    }

    /// 主な操作の面の色。上に載せる文字は、ライト・ダークとも `Color.onAccent` にする
    var fill: Color {
        switch self {
        case .orange: .accentOrange
        case .blue: .accentBlue
        case .green: .accentGreen
        case .pink: .accentPink
        case .purple: .accentPurple
        }
    }

    /// 文字・印に使う、背景との差が 4.5:1 以上ある色。リンクやタブの選択中の色（tint）にもなる
    var strong: Color {
        switch self {
        case .orange: .accentOrangeStrong
        case .blue: .accentBlueStrong
        case .green: .accentGreenStrong
        case .pink: .accentPinkStrong
        case .purple: .accentPurpleStrong
        }
    }

    /// 控えめな操作の面の色。上に載せる文字は `strong` にする
    var soft: Color {
        switch self {
        case .orange: .accentOrangeSoft
        case .blue: .accentBlueSoft
        case .green: .accentGreenSoft
        case .pink: .accentPinkSoft
        case .purple: .accentPurpleSoft
        }
    }
}

extension EnvironmentValues {
    /// 中の部品が使うアクセントカラー。変えるときは `View.accentTheme(_:)` を使う
    @Entry var accentTheme: AccentTheme = .orange
}

extension View {
    /// 中の部品のアクセントカラーと、標準の部品の tint をそろえて変える
    func accentTheme(_ theme: AccentTheme) -> some View {
        environment(\.accentTheme, theme)
            .tint(theme.strong)
    }
}

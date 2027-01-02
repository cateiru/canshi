import SwiftUI
import Testing
import UIKit

@testable import CANSHI

/// 文字と背景の色の差が、ライト・ダークと、コントラストを上げる設定のどれでも 4.5:1 以上あるかを確かめる
@MainActor
struct ColorContrastTests {
    private static let appearances: [(UIUserInterfaceStyle, UIAccessibilityContrast)] = [
        (.light, .normal), (.dark, .normal), (.light, .high), (.dark, .high),
    ]

    @Test("アクセントカラーの文字が読める", arguments: AccentTheme.allCases)
    func accent(theme: AccentTheme) {
        expectReadable(.onAccent, on: theme.fill)
        expectReadable(theme.strong, on: theme.soft)
        expectReadable(theme.strong, on: .cardBackground)
        expectReadable(theme.strong, on: .screenBackground)
    }

    @Test("基本の色の文字が読める")
    func base() {
        for background in [Color.screenBackground, .cardBackground, .noticeBackground] {
            expectReadable(.ink, on: background)
            expectReadable(.inkMuted, on: background)
        }
        expectReadable(.destructiveText, on: .cardBackground)
        expectReadable(.white, on: .destructiveFill)
        expectReadable(.white, on: .badgeFill)
    }

    private func expectReadable(
        _ foreground: Color, on background: Color, sourceLocation: SourceLocation = #_sourceLocation
    ) {
        for (style, contrast) in Self.appearances {
            let traits = UITraitCollection { traits in
                traits.userInterfaceStyle = style
                traits.accessibilityContrast = contrast
            }
            let ratio = contrastRatio(luminance(foreground, traits), luminance(background, traits))
            #expect(
                ratio >= 4.5, "style: \(style.rawValue), contrast: \(contrast.rawValue)",
                sourceLocation: sourceLocation)
        }
    }

    private func contrastRatio(_ first: Double, _ second: Double) -> Double {
        (max(first, second) + 0.05) / (min(first, second) + 0.05)
    }

    /// WCAG の相対輝度
    private func luminance(_ color: Color, _ traits: UITraitCollection) -> Double {
        var (red, green, blue) = (CGFloat.zero, CGFloat.zero, CGFloat.zero)
        UIColor(color).resolvedColor(with: traits).getRed(&red, green: &green, blue: &blue, alpha: nil)
        let linear = [red, green, blue].map { value in
            value <= 0.04045 ? value / 12.92 : pow((value + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
    }
}

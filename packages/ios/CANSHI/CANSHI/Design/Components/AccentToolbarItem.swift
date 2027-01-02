import SwiftUI

/// ツールバーの主な操作（記録するなど）。アクセントカラーの丸に、濃い色の印を置く。
///
/// 標準の `glassProminent` は印が白に決まっていて、明るいアクセントカラーの上では見えにくいため、自前で描く。
struct AccentToolbarItem: ToolbarContent {
    private let title: LocalizedStringKey
    private let systemImage: String
    private let action: () -> Void

    init(_ title: LocalizedStringKey, systemImage: String, action: @escaping () -> Void) {
        self.title = title
        self.systemImage = systemImage
        self.action = action
    }

    var body: some ToolbarContent {
        ToolbarItem(placement: .primaryAction) {
            AccentToolbarButton(title: title, systemImage: systemImage, action: action)
        }
        // 標準のガラスの背景と二重にしない
        .sharedBackgroundVisibility(.hidden)
    }
}

private struct AccentToolbarButton: View {
    let title: LocalizedStringKey
    let systemImage: String
    let action: () -> Void

    @Environment(\.accentTheme) private var theme
    @Environment(\.isEnabled) private var isEnabled

    var body: some View {
        Button(action: action) {
            Label(title, systemImage: systemImage)
                .labelStyle(.iconOnly)
                .font(.title3.weight(.medium))
                .foregroundStyle(.onAccent)
                .frame(width: 44, height: 44)
                .glassEffect(.regular.tint(theme.fill).interactive(), in: .circle)
                .contentShape(.circle)
        }
        .buttonStyle(.plain)
        .opacity(isEnabled ? 1 : 0.4)
    }
}

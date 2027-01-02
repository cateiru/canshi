import SwiftUI

/// 画面の中に置くボタン。ツールバーのボタンは標準のものを使う
struct ActionButtonStyle: ButtonStyle {
    enum Role {
        /// 画面の主な操作。1 つの画面に 1 つまで
        case primary
        case secondary
        /// 取り消せない削除。確認の画面だけで使う
        case destructive
    }

    enum Size {
        /// 幅いっぱいのボタン
        case large
        /// 行の中などに置く小さなボタン
        case compact
    }

    let role: Role
    var size: Size = .large

    @Environment(\.accentTheme) private var theme
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(size == .large ? .headline : .subheadline.weight(.semibold))
            .multilineTextAlignment(.center)
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .frame(maxWidth: size == .large ? .infinity : nil, minHeight: size == .large ? 52 : 44)
            .foregroundStyle(foreground)
            .background(background, in: .capsule)
            .contentShape(.capsule)
            .opacity(isEnabled ? (configuration.isPressed ? 0.7 : 1) : 0.4)
    }

    private var foreground: Color {
        switch role {
        case .primary: .onAccent
        case .secondary: theme.strong
        case .destructive: .white
        }
    }

    private var background: Color {
        switch role {
        case .primary: theme.fill
        case .secondary: theme.soft
        case .destructive: .destructiveFill
        }
    }
}

extension ButtonStyle where Self == ActionButtonStyle {
    static func action(_ role: ActionButtonStyle.Role, size: ActionButtonStyle.Size = .large) -> Self {
        ActionButtonStyle(role: role, size: size)
    }
}

#Preview("ボタン") {
    VStack(spacing: 12) {
        ForEach(AccentTheme.allCases) { theme in
            HStack {
                Button("記録する") {}.buttonStyle(.action(.primary))
                Button("ログイン") {}.buttonStyle(.action(.secondary))
                Button("記録") {}.buttonStyle(.action(.secondary, size: .compact))
            }
            .accentTheme(theme)
        }
        Button("記録する") {}.buttonStyle(.action(.primary)).disabled(true)
        Button("アカウントを削除") {}.buttonStyle(.action(.destructive))
    }
    .padding()
}

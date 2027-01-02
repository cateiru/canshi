import SwiftUI

/// 画面の上に小さく出す案内（オフラインなど）
struct NoticeBar: View {
    private let message: LocalizedStringKey
    private let systemImage: String

    init(_ message: LocalizedStringKey, systemImage: String) {
        self.message = message
        self.systemImage = systemImage
    }

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: systemImage)
                .foregroundStyle(.inkMuted)
                .accessibilityHidden(true)
            Text(message)
                .foregroundStyle(.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .font(.subheadline)
        .monospacedDigit()
        .padding(.horizontal, 16)
        .padding(.vertical, 11)
        .background(.noticeBackground, in: .rect(cornerRadius: 22))
    }
}

#Preview("案内") {
    NoticeBar("オフラインです。最後の更新は 17:20", systemImage: "wifi.slash")
        .padding()
        .frame(maxHeight: .infinity)
        .background(.screenBackground)
}

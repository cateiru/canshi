import SwiftUI

extension View {
    /// 画面の背景に浮かせる面。行を並べるだけなら、標準の `List`（insetGrouped）を使う
    func card() -> some View {
        padding(.horizontal, 18)
            .padding(.vertical, 16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(.cardBackground, in: .rect(cornerRadius: 26))
    }
}

#Preview("カード") {
    VStack(alignment: .leading, spacing: 4) {
        Text("カロリーが、先週より1日16kcal少なめです。").font(.headline)
        Text("食べた量は58g（前の7日は62g）").font(.footnote).foregroundStyle(.inkMuted)
    }
    .card()
    .padding()
    .frame(maxHeight: .infinity)
    .background(.screenBackground)
}

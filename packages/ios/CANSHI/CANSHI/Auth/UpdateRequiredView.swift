import SwiftUI

/// サーバーがこの版に対応しなくなったときに、ほかの画面の代わりに出す
struct UpdateRequiredView: View {
    var body: some View {
        ScrollView {
            MessageView(
                "アップデートしてください",
                message: "お使いの版の CANSHI は使えなくなりました。App\u{a0}Store で新しい版にアップデートしてください。",
                illustration: .catFace
            )
            .padding(24)
            .containerRelativeFrame(.vertical)
        }
        .scrollBounceBehavior(.basedOnSize)
        .background(.screenBackground)
    }
}

#Preview("アップデートが要るとき") {
    UpdateRequiredView()
}

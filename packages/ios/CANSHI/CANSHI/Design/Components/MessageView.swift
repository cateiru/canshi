import SwiftUI

/// 中身がないとき・表示できないときに、絵と文と次の操作を中央に出す
struct MessageView<Actions: View>: View {
    private let title: LocalizedStringKey
    private let message: LocalizedStringKey
    private let illustration: Illustration
    private let actions: Actions

    init(
        _ title: LocalizedStringKey, message: LocalizedStringKey, illustration: Illustration,
        @ViewBuilder actions: () -> Actions = { EmptyView() }
    ) {
        self.title = title
        self.message = message
        self.illustration = illustration
        self.actions = actions()
    }

    var body: some View {
        VStack(spacing: 10) {
            IllustrationIcon(illustration, size: 96)
            Text(title)
                .font(.title2.bold())
                .foregroundStyle(.ink)
                .padding(.top, 8)
                .accessibilityAddTraits(.isHeader)
            Text(message)
                .font(.subheadline)
                .foregroundStyle(.inkMuted)
            VStack(spacing: 12) { actions }
                .padding(.top, 12)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
    }
}

#Preview("中身がないとき") {
    MessageView(
        "嘔吐の記録はありません",
        message: "吐いたときに、量や色、写真を残しておくと、病院で伝えやすくなります。",
        illustration: .vomit
    )
    .padding(32)
    .frame(maxHeight: .infinity)
    .background(.screenBackground)
}

#Preview("表示できないとき") {
    MessageView(
        "表示できませんでした",
        message: "しばらく待ってから、もう一度お試しください。",
        illustration: .catFace
    ) {
        Button("もう一度試す") {}.buttonStyle(.action(.primary))
        Button("お問い合わせ") {}.buttonStyle(.action(.secondary))
    }
    .card()
    .padding()
    .frame(maxHeight: .infinity)
    .background(.screenBackground)
}

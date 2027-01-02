#if DEBUG
    import SwiftUI

    /// 部品を 1 つの画面に並べた見本。ライト・ダークと、アクセントカラーの組み合わせを確かめる
    private struct ComponentsPreview: View {
        @State private var theme: AccentTheme

        init(theme: AccentTheme) {
            _theme = State(initialValue: theme)
        }

        var body: some View {
            NavigationStack {
                ScrollView {
                    VStack(alignment: .leading, spacing: 22) {
                        // 動かせるプレビューでは、ここで 5 色を切り替えられる
                        Picker("アクセントカラー", selection: $theme) {
                            ForEach(AccentTheme.allCases) { Text($0.label).tag($0) }
                        }
                        NoticeBar("オフラインです。最後の更新は 17:20", systemImage: "wifi.slash")
                        HStack(spacing: 10) {
                            CatAvatar()
                            ItemRow(Text("くろまめ").bold(), subtitle: Text("ごはん 114kcal・嘔吐 1回"), illustration: .feeding)
                        }
                        .card()
                        .catCoat(.black)
                        MessageView(
                            "最初の記録をつけましょう", message: "気になるものから始められます。", illustration: .catFace
                        ) {
                            Button("記録する") {}.buttonStyle(.action(.primary))
                            Button("あとで") {}.buttonStyle(.action(.secondary))
                        }
                        .card()
                    }
                    .padding(16)
                }
                .background(.screenBackground)
                .navigationTitle("部品")
                .toolbar {
                    AccentToolbarItem("記録する", systemImage: "plus") {}
                }
            }
            .accentTheme(theme)
        }
    }

    #Preview("部品（ライト）", arguments: AccentTheme.allCases) { theme in
        ComponentsPreview(theme: theme).preferredColorScheme(.light)
    }

    #Preview("部品（ダーク）", arguments: AccentTheme.allCases) { theme in
        ComponentsPreview(theme: theme).preferredColorScheme(.dark)
    }
#endif

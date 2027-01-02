#if DEBUG
    import SwiftUI

    /// 色と文字の見本。アクセントカラー 5 色を並べ、ライト・ダークはプレビューごとに分ける
    private struct FoundationsPreview: View {
        var body: some View {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    ForEach(AccentTheme.allCases) { theme in
                        AccentSample().accentTheme(theme)
                    }
                    BaseColorSample()
                    TypographySample()
                }
                .padding(16)
            }
            .foregroundStyle(.ink)
            .background(.screenBackground)
        }
    }

    private struct AccentSample: View {
        @Environment(\.accentTheme) private var theme

        var body: some View {
            HStack(spacing: 8) {
                Text("主な操作")
                    .foregroundStyle(.onAccent)
                    .sampleChip(theme.fill)
                Text("控えめな操作")
                    .foregroundStyle(theme.strong)
                    .sampleChip(theme.soft)
                Text(theme.label)
                    .foregroundStyle(.tint)
                    .sampleChip(.cardBackground)
            }
            .font(.subheadline.weight(.semibold))
        }
    }

    private struct BaseColorSample: View {
        private let colors: [(name: String, color: Color)] = [
            ("ink", .ink),
            ("inkMuted", .inkMuted),
            ("hairline", .hairline),
            ("screenBackground", .screenBackground),
            ("cardBackground", .cardBackground),
            ("noticeBackground", .noticeBackground),
            ("badgeFill", .badgeFill),
            ("destructiveText", .destructiveText),
            ("destructiveFill", .destructiveFill),
        ]

        var body: some View {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 104), alignment: .top)], alignment: .leading, spacing: 12) {
                ForEach(colors, id: \.name) { sample in
                    VStack(alignment: .leading, spacing: 4) {
                        RoundedRectangle(cornerRadius: 12)
                            .fill(sample.color)
                            .strokeBorder(.hairline)
                            .frame(height: 44)
                        Text(verbatim: sample.name)
                            .font(.caption2)
                            .foregroundStyle(.inkMuted)
                    }
                }
            }
        }
    }

    private struct TypographySample: View {
        var body: some View {
            VStack(alignment: .leading, spacing: 6) {
                Text("largeTitle：画面の名前").font(.largeTitle.bold())
                Text("title：ねこの名前").font(.title.bold())
                Text("title2：空の画面の見出し").font(.title2.bold())
                Text("title3：大きな見出し").font(.title3.bold())
                Text("headline：まとまりの見出し").font(.headline)
                Text("body：行の文字").font(.body)
                Text("subheadline：行の説明").font(.subheadline).foregroundStyle(.inkMuted)
                Text("footnote：補足").font(.footnote).foregroundStyle(.inkMuted)
                Text("caption：グラフの目盛り").font(.caption).foregroundStyle(.inkMuted)
            }
        }
    }

    extension View {
        fileprivate func sampleChip(_ background: Color) -> some View {
            frame(maxWidth: .infinity, minHeight: 44)
                .background(background, in: .capsule)
        }
    }

    #Preview("ライト") {
        FoundationsPreview().preferredColorScheme(.light)
    }

    #Preview("ダーク") {
        FoundationsPreview().preferredColorScheme(.dark)
    }
#endif

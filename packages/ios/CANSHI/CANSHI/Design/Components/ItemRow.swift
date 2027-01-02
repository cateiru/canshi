import SwiftUI

/// アイコン・名前・説明・値を並べる行。標準の `List` の中に置き、移る行は `NavigationLink` で包む。
///
/// アクセシビリティの文字の大きさでは、縦に積む。
struct ItemRow<Leading: View, Trailing: View>: View {
    private let title: Text
    private let subtitle: Text?
    private let leading: Leading
    private let trailing: Trailing

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    init(
        _ title: Text, subtitle: Text? = nil,
        @ViewBuilder leading: () -> Leading, @ViewBuilder trailing: () -> Trailing
    ) {
        self.title = title
        self.subtitle = subtitle
        self.leading = leading()
        self.trailing = trailing()
    }

    var body: some View {
        let layout =
            dynamicTypeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(spacing: 12))
        layout {
            leading
            VStack(alignment: .leading, spacing: 0) {
                title
                    .foregroundStyle(.ink)
                subtitle?
                    .font(.subheadline)
                    .foregroundStyle(.inkMuted)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            trailing
                .foregroundStyle(.inkMuted)
                .monospacedDigit()
        }
    }
}

extension ItemRow where Leading == IllustrationIcon {
    init(
        _ title: Text, subtitle: Text? = nil, illustration: Illustration,
        @ViewBuilder trailing: () -> Trailing
    ) {
        self.init(title, subtitle: subtitle, leading: { IllustrationIcon(illustration) }, trailing: trailing)
    }
}

extension ItemRow where Leading == IllustrationIcon, Trailing == Text? {
    /// - Parameter value: 右端に出す値（時刻・量など）
    init(_ title: Text, subtitle: Text? = nil, illustration: Illustration, value: Text? = nil) {
        self.init(title, subtitle: subtitle, illustration: illustration, trailing: { value })
    }
}

/// `List` の `Section` や、カードの上に置く見出し
struct SectionHeading: View {
    private let title: LocalizedStringKey

    init(_ title: LocalizedStringKey) {
        self.title = title
    }

    var body: some View {
        Text(title)
            .font(.headline)
            .foregroundStyle(.ink)
            .textCase(nil)
            .accessibilityAddTraits(.isHeader)
    }
}

#if DEBUG
    private struct ItemRowPreview: View {
        var body: some View {
            NavigationStack {
                List {
                    Section {
                        ItemRow(Text("夜ごはん"), subtitle: Text("19:00・こむぎ、くろまめ"), illustration: .feedingSchedule) {
                            Button("記録") {}.buttonStyle(.action(.secondary, size: .compact))
                        }
                    } header: {
                        SectionHeading("やること")
                    }
                    Section {
                        NavigationLink(value: 1) {
                            ItemRow(
                                Text("うんち"), subtitle: Text("くろまめ・ふつう"), illustration: .poop,
                                value: Text("14:30"))
                        }
                        .catCoat(.black)
                        NavigationLink(value: 2) {
                            ItemRow(Text("体重"), illustration: .weight, value: Text("4.20kg"))
                        }
                        NavigationLink(value: 3) {
                            ItemRow(Text("こむぎ").bold(), subtitle: Text("メス・3歳2ヶ月")) {
                                CatAvatar(size: 64)
                            } trailing: {
                                Text("4.20kg")
                            }
                        }
                    } header: {
                        SectionHeading("きょうの記録")
                    }
                }
                .listStyle(.insetGrouped)
            }
        }
    }

    #Preview("行") {
        ItemRowPreview()
    }

    #Preview("行（大きな文字）") {
        ItemRowPreview().dynamicTypeSize(.accessibility2)
    }
#endif

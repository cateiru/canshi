import SwiftUI

/// 写真のない猫の、丸いプロフィール画像。`View.catCoat(_:)` の毛色で描く。
///
/// 名前を隣に書く場所に置くため、読み上げの対象にしない。
struct CatAvatar: View {
    /// 丸に対する顔の大きさ
    private static let faceRatio: CGFloat = 0.72

    private let baseSize: CGFloat
    @ScaledMetric private var size: CGFloat
    @Environment(\.catCoat) private var coat

    /// - Parameter size: 標準の文字の大きさのときの直径。中のアイコンと同じ割合で広がる
    init(size: CGFloat = 36) {
        baseSize = size
        _size = ScaledMetric(wrappedValue: size, relativeTo: .largeTitle)
    }

    var body: some View {
        IllustrationIcon(.catFace, size: baseSize * Self.faceRatio)
            .frame(width: size, height: size)
            .background(coat.avatarBackground, in: .circle)
    }
}

extension CatCoat? {
    /// 毛色が沈まない背景の色。黒・灰色の系統は寒色、ほかは暖色にする
    fileprivate var avatarBackground: Color {
        switch self {
        case .black, .silver, .blue, .tortoiseshell, .blueCream: .avatarCool
        case .brown, .red, .cream, .darkBrown, .white, nil: .avatarWarm
        }
    }
}

#Preview("猫の画像") {
    LazyVGrid(columns: [GridItem(.adaptive(minimum: 72))], spacing: 12) {
        ForEach([nil] + CatCoat.allCases, id: \.self) { coat in
            CatAvatar(size: 64).catCoat(coat)
        }
    }
    .padding()
    .frame(maxHeight: .infinity)
    .background(.cardBackground)
}

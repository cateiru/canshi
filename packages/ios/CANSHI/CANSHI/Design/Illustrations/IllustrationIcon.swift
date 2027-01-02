import SwiftUI

/// イラストのアイコン。中の猫は `View.catCoat(_:)` で選んだ毛色になる。
///
/// 隣の文字やボタンの名前で意味が伝わる場所に置くため、読み上げの対象にしない。
struct IllustrationIcon: View {
    let illustration: Illustration
    /// 文字の色（`foregroundStyle`）の 1 色で描く。タブの印や、まだ記録していない予定に使う
    let isMonochrome: Bool

    @ScaledMetric private var size: CGFloat
    @Environment(\.catCoat) private var coat
    @Environment(\.colorScheme) private var colorScheme

    /// - Parameter size: 標準の文字の大きさのときの、1 辺の長さ。文字の大きさに合わせて広がる
    init(_ illustration: Illustration, size: CGFloat = 32, isMonochrome: Bool = false) {
        self.illustration = illustration
        self.isMonochrome = isMonochrome
        // 文字ほど大きくしなくても見分けられるため、広がり方の小さい largeTitle に合わせる
        _size = ScaledMetric(wrappedValue: size, relativeTo: .largeTitle)
    }

    var body: some View {
        let drawing = IllustrationDrawing(
            layers: illustration.layers,
            colors: IllustrationColors(coat: coat, isDark: colorScheme == .dark)
        )
        Canvas { context, canvasSize in
            context.scaleBy(x: canvasSize.width / 24, y: canvasSize.height / 24)
            if isMonochrome {
                drawing.drawMonochrome(in: context)
            } else {
                drawing.draw(in: context)
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

extension EnvironmentValues {
    /// 中のアイコンの猫の毛色。nil は未設定で、クリーム色になる
    @Entry var catCoat: CatCoat?
}

extension View {
    /// 中のアイコン（`IllustrationIcon`）の猫を、この毛色で塗る
    func catCoat(_ coat: CatCoat?) -> some View {
        environment(\.catCoat, coat)
    }
}

private struct IllustrationDrawing {
    let layers: [IllustrationLayer]
    let colors: IllustrationColors

    /// 単色で描くときの塗りの濃さ（Web の RecordIcons と同じ）
    private static let monochromeFillOpacity = 0.18

    func draw(in context: GraphicsContext) {
        for layer in layers {
            switch layer {
            case .base(let paint, let data, let evenOdd):
                fill(data, with: paint, evenOdd: evenOdd, in: context)
            case .cover(let paint, let data), .solid(let paint, let data):
                fill(data, with: paint, in: context)
            case .line(let paint, let data, let width, let cap):
                guard let value = colors.value(of: paint), let path = Path(illustrationData: data) else { continue }
                context.stroke(path, with: .color(Color.hex(value)), style: strokeStyle(width: width, cap: cap))
            }
        }
    }

    func drawMonochrome(in context: GraphicsContext) {
        // 奥の塗りは重なったところが濃くならないよう、1 枚にまとめてから薄くする
        var faded = context
        faded.opacity = Self.monochromeFillOpacity
        faded.drawLayer { layer in
            for case .base(_, let data, let evenOdd) in layers {
                guard let path = Path(illustrationData: data) else { continue }
                layer.fill(path, with: .foreground, style: FillStyle(eoFill: evenOdd))
            }
        }
        for layer in layers {
            switch layer {
            case .base:
                continue
            case .cover(_, let data):
                guard let path = Path(illustrationData: data) else { continue }
                var eraser = context
                eraser.blendMode = .destinationOut
                eraser.fill(path, with: .color(.black))
                var faded = context
                faded.opacity = Self.monochromeFillOpacity
                faded.fill(path, with: .foreground)
            case .solid(_, let data):
                guard let path = Path(illustrationData: data) else { continue }
                context.fill(path, with: .foreground)
            case .line(_, let data, let width, let cap):
                guard let path = Path(illustrationData: data) else { continue }
                context.stroke(path, with: .foreground, style: strokeStyle(width: width, cap: cap))
            }
        }
    }

    private func fill(
        _ data: String, with paint: IllustrationPaint, evenOdd: Bool = false, in context: GraphicsContext
    ) {
        guard let value = colors.value(of: paint), let path = Path(illustrationData: data) else { return }
        context.fill(path, with: .color(Color.hex(value)), style: FillStyle(eoFill: evenOdd))
        if paint == .coat, let patch = colors.coat?.palette.patch {
            fillCoatPatch(in: path, color: Color.hex(patch), context: context)
        }
    }

    /// 2 色が混ざる毛色の斑を、塗る形（顔・胴・前足）ごとに、その外接する四角を覆う大きさで描く
    private func fillCoatPatch(in path: Path, color: Color, context: GraphicsContext) {
        guard let patch = Path(illustrationData: IllustrationDefaults.coatPatch) else { return }
        let bounds = path.boundingRect
        let scale = max(bounds.width, bounds.height) / 64
        let transform = CGAffineTransform(translationX: bounds.midX, y: bounds.midY)
            .scaledBy(x: scale, y: scale)
            .translatedBy(x: -32, y: -32)
        var clipped = context
        clipped.clip(to: path)
        clipped.fill(patch.applying(transform), with: .color(color))
    }

    private func strokeStyle(width: CGFloat, cap: CGLineCap) -> StrokeStyle {
        StrokeStyle(lineWidth: width, lineCap: cap, lineJoin: .round)
    }
}

extension Color {
    // init にすると、プレビューのビルドだけが self.init の呼び出しで失敗する
    fileprivate static func hex(_ hex: UInt32) -> Color {
        Color(
            .sRGB,
            red: Double(hex >> 16 & 0xff) / 255,
            green: Double(hex >> 8 & 0xff) / 255,
            blue: Double(hex & 0xff) / 255
        )
    }
}

#if DEBUG
    private struct IllustrationGrid: View {
        var illustrations = Illustration.allCases
        var size: CGFloat = 40
        var isMonochrome = false

        var body: some View {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: size), spacing: 6)], spacing: 6) {
                ForEach(illustrations, id: \.self) { illustration in
                    IllustrationIcon(illustration, size: size, isMonochrome: isMonochrome)
                }
            }
        }
    }

    private struct CoatGrid: View {
        private let coats: [CatCoat?] = [nil] + CatCoat.allCases
        private let illustrations: [Illustration] = [
            .catFace, .feeding, .poop, .water, .vomit, .broom, .expense, .memo,
        ]

        var body: some View {
            VStack(spacing: 8) {
                ForEach(coats, id: \.self) { coat in
                    HStack {
                        Text(coat?.label ?? "未設定")
                            .font(.caption2)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        ForEach(illustrations, id: \.self) { illustration in
                            IllustrationIcon(illustration, size: 34)
                        }
                    }
                    .catCoat(coat)
                }
            }
        }
    }

    #Preview("すべてのアイコン") {
        VStack(spacing: 20) {
            IllustrationGrid()
            IllustrationGrid(isMonochrome: true)
                .foregroundStyle(.tint)
        }
        .padding()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(.cardBackground)
        .accentTheme(.orange)
    }

    #Preview("毛色（ライト）") {
        CoatGrid()
            .padding()
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(.cardBackground)
            .preferredColorScheme(.light)
    }

    #Preview("毛色（ダーク）") {
        CoatGrid()
            .padding()
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(.cardBackground)
            .preferredColorScheme(.dark)
    }
#endif

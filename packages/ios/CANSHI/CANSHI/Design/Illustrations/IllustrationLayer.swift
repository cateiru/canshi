import SwiftUI

/// イラストのアイコンを作る形の 1 つ。`path` は絶対座標の M・L・C・Z だけを空白で区切ったもの
enum IllustrationLayer {
    /// 輪郭の奥の塗り。単色では、まとめて薄く塗る
    case base(IllustrationPaint, String, evenOdd: Bool = false)
    /// 奥にある線を隠す、手前の塗り。単色では、奥の線を消してから薄く塗る
    case cover(IllustrationPaint, String)
    /// 輪郭と同じ濃さで塗りつぶす形。単色でも薄くしない
    case solid(IllustrationPaint, String)
    case line(IllustrationPaint, String, width: CGFloat, cap: CGLineCap = .round)
}

/// 形の色。毛色とライト・ダークで変わるものは、役割で指定する
enum IllustrationPaint: Equatable {
    case color(UInt32)
    /// 猫の毛
    case coat
    /// 猫の耳の内側
    case ear
    /// 猫の目・口
    case feature
    /// 塗りに接する輪郭
    case outline
    /// 塗りに接さず、背景に直接描く線
    case line
}

struct CatCoatPalette {
    let fill: UInt32
    /// 2 色が混ざる毛色の、もう 1 色の斑
    let patch: UInt32?
    /// 黒系の毛色の、ライトでの目・口。この毛色では耳の内側を塗らない
    let lightFeature: UInt32?
    /// ダークでの輪郭と目・口
    let darkLine: UInt32
}

/// 毛色とライト・ダークから、役割ごとの色を決める。規則は Web の `CatCoatPatternDefs` と同じ
struct IllustrationColors {
    let coat: CatCoat?
    let isDark: Bool

    /// 塗らないときは nil
    func value(of paint: IllustrationPaint) -> UInt32? {
        let palette = coat?.palette
        let outline = (isDark ? palette?.darkLine : nil) ?? IllustrationDefaults.outline
        return switch paint {
        case .color(let value): value
        case .coat: palette?.fill ?? IllustrationDefaults.coat
        case .ear: palette?.lightFeature == nil ? IllustrationDefaults.ear : nil
        case .feature: (isDark ? nil : palette?.lightFeature) ?? outline
        case .outline: outline
        case .line: isDark ? IllustrationDefaults.darkLine : IllustrationDefaults.lightLine
        }
    }
}

extension Path {
    /// `M 5 7 L 5 2 C 1 2 3 4 5 6 Z` の形のパスを読む。読めないときは nil
    init?(illustrationData data: String) {
        var path = Path()
        var tokens = data.split(separator: " ")[...]

        func nextPoint() -> CGPoint? {
            guard let x = tokens.popFirst().flatMap({ Double($0) }),
                let y = tokens.popFirst().flatMap({ Double($0) })
            else { return nil }
            return CGPoint(x: x, y: y)
        }

        while let command = tokens.popFirst() {
            switch command {
            case "M":
                guard let point = nextPoint() else { return nil }
                path.move(to: point)
            case "L":
                guard let point = nextPoint() else { return nil }
                path.addLine(to: point)
            case "C":
                guard let control1 = nextPoint(), let control2 = nextPoint(), let point = nextPoint() else {
                    return nil
                }
                path.addCurve(to: point, control1: control1, control2: control2)
            case "Z":
                path.closeSubpath()
            default:
                return nil
            }
        }
        self = path
    }
}

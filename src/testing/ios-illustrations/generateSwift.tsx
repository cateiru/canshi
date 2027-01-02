import * as RecordIcons from "@canshi/shared/ui/RecordIcons";
import type { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CAT_COAT_COLORS, type CatCoatColor } from "@/db/schema";
import { COAT_COLOR_LABEL } from "@/domain/cats/labels";
import {
  CoatArt,
  darkIconCoatFeatureColor,
  darkThemeIconLineColor,
  iconPalette,
} from "@/presentation/cats/CoatArt";
import { toGraphqlEnum } from "@/presentation/graphql/enumValues";
import styles from "../../../packages/shared/src/ui/RecordIcons/RecordIcons.module.css";
import {
  ellipsePath,
  IDENTITY,
  type Matrix,
  multiply,
  normalizePath,
  parseTransform,
  roundedRectPath,
  scaleOf,
} from "./svgPath";

const HEADER = `// swift-format-ignore-file
// pnpm ios:illustrations で、Web の RecordIcons・CoatArt から作るファイル。手で直さない
`;

/** 親から受け継ぐ指定。fill・stroke は Swift の IllustrationPaint の書き方で、null は塗らない・引かない */
type Inherited = {
  matrix: Matrix;
  inFills: boolean;
  stroke: string | null;
  strokeWidth: number;
  lineCap: string;
};

function colorLiteral(hex: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) {
    throw new Error(`色は #rrggbb で書いてください: ${hex}`);
  }
  return `0x${match[1].toLowerCase()}`;
}

function parsePaint(value: string): string | null {
  if (value === "none") {
    return null;
  }
  // 輪郭の線だけ、CSS 変数で色を差し替えられるようにしている
  return value.startsWith("var(--illustration-outline")
    ? ".outline"
    : `.color(${colorLiteral(value)})`;
}

function numberAttribute(element: Element, name: string): number {
  return Number(element.getAttribute(name) ?? 0);
}

function geometryOf(element: Element): string {
  const read = (name: string) => numberAttribute(element, name);
  switch (element.tagName) {
    case "path":
      return element.getAttribute("d") ?? "";
    case "circle":
      return ellipsePath(read("cx"), read("cy"), read("r"), read("r"));
    case "ellipse":
      return ellipsePath(read("cx"), read("cy"), read("rx"), read("ry"));
    case "rect":
      return roundedRectPath(
        read("x"),
        read("y"),
        read("width"),
        read("height"),
        read("rx"),
      );
    default:
      throw new Error(`対応していない要素です: ${element.tagName}`);
  }
}

/** 図形 1 つを、塗りと線の Swift の値にする。CSS の class の指定は RecordIcons.module.css と同じ意味にする */
function shapeLayers(element: Element, inherited: Inherited): string[] {
  const has = (className: string) => element.classList.contains(className);
  const path = normalizePath(geometryOf(element), inherited.matrix);
  const fillAttribute = element.getAttribute("fill");
  const fill = has(styles.catCoat)
    ? ".coat"
    : has(styles.catEar)
      ? ".ear"
      : has(styles.outlineFill)
        ? ".outline"
        : fillAttribute && parsePaint(fillAttribute);

  const layers: string[] = [];
  if (fill) {
    const evenOdd = element.getAttribute("fill-rule") === "evenodd";
    const kind = inherited.inFills
      ? "base"
      : has(styles.foregroundFill)
        ? "cover"
        : has(styles.outlineFill)
          ? "solid"
          : null;
    if (!kind || (evenOdd && kind !== "base")) {
      throw new Error(`単色表示での塗り方が決まりません: ${element.outerHTML}`);
    }
    layers.push(
      `.${kind}(${fill}, "${path}"${evenOdd ? ", evenOdd: true" : ""})`,
    );
  }
  if (inherited.stroke) {
    const width = Number(
      (inherited.strokeWidth * scaleOf(inherited.matrix)).toFixed(3),
    );
    const cap = inherited.lineCap === "butt" ? ", cap: .butt" : "";
    layers.push(`.line(${inherited.stroke}, "${path}", width: ${width}${cap})`);
  }
  return layers;
}

function collectLayers(element: Element, parent: Inherited): string[] {
  const has = (className: string) => element.classList.contains(className);
  const strokeAttribute = element.getAttribute("stroke");
  const inherited: Inherited = {
    matrix: multiply(
      parent.matrix,
      parseTransform(element.getAttribute("transform")),
    ),
    inFills: parent.inFills || has(styles.fills),
    stroke: has(styles.catFeature)
      ? ".feature"
      : has(styles.line)
        ? ".line"
        : strokeAttribute
          ? parsePaint(strokeAttribute)
          : parent.stroke,
    strokeWidth: Number(
      element.getAttribute("stroke-width") ?? parent.strokeWidth,
    ),
    lineCap: element.getAttribute("stroke-linecap") ?? parent.lineCap,
  };
  return element.tagName === "svg" || element.tagName === "g"
    ? [...element.children].flatMap((child) => collectLayers(child, inherited))
    : shapeLayers(element, inherited);
}

function parseSvg(markup: string): Element {
  return new DOMParser().parseFromString(markup, "image/svg+xml")
    .documentElement;
}

/** RecordIcons から書き出しているアイコン（名前が Icon で終わるコンポーネント）をすべて、名前順に並べる */
const ICONS = Object.entries(RecordIcons as Record<string, unknown>)
  .filter(
    (entry): entry is [string, ComponentType<RecordIcons.RecordIconProps>] =>
      entry[0].endsWith("Icon") && typeof entry[1] === "function",
  )
  .map(([name, Icon]) => ({
    name: (name[0].toLowerCase() + name.slice(1)).replace(/Icon$/, ""),
    Icon,
  }))
  .sort((a, b) => (a.name < b.name ? -1 : 1));

/** アイコンの形（Illustration.generated.swift） */
export function generateIllustrationSwift(): string {
  const cases = ICONS.map(({ name }) => `    case ${name}`);
  const layers = ICONS.flatMap(({ name, Icon }) => [
    `        case .${name}:`,
    "            [",
    ...collectLayers(
      parseSvg(
        renderToStaticMarkup(<Icon xmlns="http://www.w3.org/2000/svg" />),
      ),
      {
        matrix: IDENTITY,
        inFills: false,
        stroke: null,
        strokeWidth: 1,
        lineCap: "butt",
      },
    ).map((layer) => `                ${layer},`),
    "            ]",
  ]);

  return `${HEADER}
import SwiftUI

/// イラストのアイコン。座標は 24×24
enum Illustration: String, CaseIterable {
${cases.join("\n")}

    /// 奥から順に描く形
    var layers: [IllustrationLayer] {
        switch self {
${layers.join("\n")}
        }
    }
}
`;
}

function swiftCoatCase(coatColor: CatCoatColor): string {
  return coatColor.replace(/_(\w)/g, (_, letter) => letter.toUpperCase());
}

/** 2 色が混ざる毛色の、もう 1 色の斑の形 */
function coatPatchPath(): string {
  const art = parseSvg(
    renderToStaticMarkup(
      <svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <CoatArt palette={{ fill: "#000000", patch: "#ffffff" }} />
      </svg>,
    ),
  );
  return normalizePath(art.children[1].getAttribute("d") ?? "");
}

/** 耳の内側の色。どのアイコンも同じ */
function earColor(): string {
  const icon = parseSvg(
    renderToStaticMarkup(
      <RecordIcons.CatFaceIcon xmlns="http://www.w3.org/2000/svg" />,
    ),
  );
  const ear = icon.querySelector(`[class~="${styles.catEar}"]`);
  return colorLiteral(ear?.getAttribute("fill") ?? "");
}

/** tokens.css の色。ライトの値を先に、ダークで上書きしていればその値を 2 つ目に返す */
function tokenColors(tokensCss: string, name: string): string[] {
  return [...tokensCss.matchAll(new RegExp(`${name}: (#\\w+);`, "g"))].map(
    ([, hex]) => colorLiteral(hex),
  );
}

/** 毛色と、アイコンの決まった色（CatCoat.generated.swift） */
export function generateCatCoatSwift(tokensCss: string): string {
  const coats = CAT_COAT_COLORS.map((coatColor) => {
    const { fill, patch } = iconPalette(coatColor);
    const feature = darkIconCoatFeatureColor(coatColor);
    return {
      name: swiftCoatCase(coatColor),
      raw: toGraphqlEnum(coatColor),
      label: COAT_COLOR_LABEL[coatColor],
      palette: [
        `fill: ${colorLiteral(fill)}`,
        `patch: ${patch ? colorLiteral(patch) : "nil"}`,
        `lightFeature: ${feature ? colorLiteral(feature) : "nil"}`,
        `darkLine: ${colorLiteral(darkThemeIconLineColor(coatColor))}`,
      ].join(", "),
    };
  });
  const [outline] = tokenColors(tokensCss, "--color-illustration-outline");
  const [lightLine, darkLine] = tokenColors(
    tokensCss,
    "--color-illustration-line",
  );

  return `${HEADER}
import Foundation

/// 猫の毛色。値の名前は GraphQL の CatCoatColor と同じ
enum CatCoat: String, CaseIterable {
${coats.map(({ name, raw }) => `    case ${name} = "${raw}"`).join("\n")}

    var label: LocalizedStringResource {
        switch self {
${coats.map(({ name, label }) => `        case .${name}: "${label}"`).join("\n")}
        }
    }

    var palette: CatCoatPalette {
        switch self {
${coats.map(({ name, palette }) => `        case .${name}: CatCoatPalette(${palette})`).join("\n")}
        }
    }
}

/// 毛色によらないアイコンの色と形
enum IllustrationDefaults {
    /// 毛色が未設定のときの猫の塗り
    static let coat: UInt32 = ${colorLiteral(RecordIcons.DEFAULT_CAT_COAT)}
    static let ear: UInt32 = ${earColor()}
    static let outline: UInt32 = ${outline}
    static let lightLine: UInt32 = ${lightLine}
    static let darkLine: UInt32 = ${darkLine}
    /// 2 色が混ざる毛色の斑。座標は 64×64
    static let coatPatch = "${coatPatchPath()}"
}
`;
}

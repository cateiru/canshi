// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Auth0 のログイン画面のテーマ（infra/auth0/branding.tf）は、CANSHI のデザイントークンの色を 16 進数で
 * 書き写している（OpenTofu からは CSS を読めないため）。トークンを変えたときに写し忘れないよう、一致を確かめる
 */
const read = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const tokensCss = read("packages/shared/src/styles/tokens.css");
const loginViewCss = read(
  "src/features/auth/presentation/LoginView.module.css",
);
const brandingTf = read("infra/auth0/branding.tf");

/** tokens.css の `:root { ... }`（ライトテーマ）の宣言 */
function rootTokens() {
  const start = tokensCss.indexOf(":root {");
  const body = tokensCss.slice(start, tokensCss.indexOf("\n}", start));
  const tokens = new Map<string, string>();
  for (const match of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    tokens.set(match[1], match[2].trim());
  }
  return tokens;
}

function toRgb(hex: string) {
  const digits = hex.replace("#", "");
  const full =
    digits.length === 3
      ? [...digits].map((digit) => digit + digit).join("")
      : digits;
  return [0, 2, 4].map((index) =>
    Number.parseInt(full.slice(index, index + 2), 16),
  );
}

function toHex(rgb: number[]) {
  return `#${rgb.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** `color-mix(in srgb, <color> <percent>, <base>)` を 16 進数にする */
function mix(color: string, percent: number, base: string) {
  const [colorRgb, baseRgb] = [toRgb(color), toRgb(base)];
  return toHex(
    colorRgb.map((value, index) =>
      Math.round((value * percent + baseRgb[index] * (100 - percent)) / 100),
    ),
  );
}

/** branding.tf の `canshi_colors` */
function brandingColors() {
  const block = brandingTf.match(/canshi_colors = \{([^}]*)\}/)?.[1] ?? "";
  return Object.fromEntries(
    [...block.matchAll(/(\w+)\s*=\s*"(#[0-9a-f]{6})"/g)].map((match) => [
      match[1],
      match[2],
    ]),
  );
}

describe("Auth0 のログイン画面のテーマの色", () => {
  it("tokens.css のライトテーマの色と一致する", () => {
    const tokens = rootTokens();
    const token = (name: string) => {
      const value = tokens.get(name);
      expect(value, `${name} が tokens.css にない`).toBeDefined();
      return value ?? "";
    };
    const percent = (name: string) => Number.parseFloat(token(name));

    const ink = token("--color-ink");
    const bg = token("--color-bg");
    const surfacePercent = Number.parseFloat(
      loginViewCss.match(
        /\.welcome \{[^}]*background: color-mix\(in srgb, var\(--color-ink\) ([\d.]+)%, var\(--color-bg\)\)/,
      )?.[1] ?? "NaN",
    );
    expect(
      surfacePercent,
      "LoginView.module.css の .welcome の背景の色が読めない",
    ).not.toBeNaN();

    expect(brandingColors()).toEqual({
      bg: toHex(toRgb(bg)),
      ink,
      ink_muted: mix(ink, percent("--mix-ink-muted"), bg),
      border_input: mix(ink, percent("--mix-border-input"), bg),
      border_subtle: mix(ink, percent("--mix-border-subtle"), bg),
      surface: mix(ink, surfacePercent, bg),
      accent_strong: token("--accent-strong-light"),
      error: token("--color-error-strong"),
      success: token("--color-success-strong"),
    });
  });
});

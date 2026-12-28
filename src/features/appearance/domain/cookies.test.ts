import { afterEach, describe, expect, it } from "vitest";
import {
  applyAppearanceScript,
  changedAppearanceCookies,
  needsCookieRenewal,
  readSavedAppearance,
  reissuedAppearanceCookies,
} from "./cookies";

const NAMES = [
  "canshi-theme",
  "canshi-accent",
  "canshi-contrast",
  "canshi-font-size",
  "canshi-appearance-issued",
];

afterEach(() => {
  for (const name of NAMES) {
    // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API は jsdom にない
    document.cookie = `${name}=; Max-Age=0; Path=/`;
  }
  for (const key of Object.keys(document.documentElement.dataset)) {
    delete document.documentElement.dataset[key];
  }
});

function writeCookies(...cookies: string[]) {
  for (const cookie of cookies) {
    // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API は jsdom にない
    document.cookie = cookie;
  }
}

/** `document.cookie` を、サーバーが読む `Cookie` ヘッダーとして読む */
function readCookie(name: string): string | undefined {
  return document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

function runScript() {
  // ブラウザと同じく、ほかのコードに頼らず単独で動くことも確かめる
  new Function(applyAppearanceScript)();
  return { ...document.documentElement.dataset };
}

describe("reissuedAppearanceCookies", () => {
  it("前の版が付けた設定を、JavaScript から読める形で約 400 日付け直す", () => {
    const saved: Record<string, string> = {
      "canshi-theme": "dark",
      "canshi-font-size": "large",
    };

    const cookies = reissuedAppearanceCookies((name) => saved[name]);

    expect(cookies).toEqual([
      "canshi-theme=dark; Path=/; Max-Age=34560000; SameSite=Lax",
      "canshi-font-size=large; Path=/; Max-Age=34560000; SameSite=Lax",
      "canshi-appearance-issued=2; Path=/; Max-Age=34560000; SameSite=Lax",
    ]);
  });

  it("設定がないとき・知らない値だけのときは、印だけを付ける", () => {
    const mark = [
      "canshi-appearance-issued=2; Path=/; Max-Age=34560000; SameSite=Lax",
    ];

    expect(reissuedAppearanceCookies(() => undefined)).toEqual(mark);
    expect(
      reissuedAppearanceCookies((name) =>
        name === "canshi-theme" ? "sepia; Domain=example.com" : undefined,
      ),
    ).toEqual(mark);
  });

  it("付け直した後は頼まず、ブラウザで設定を変えたらもう一度頼む", () => {
    writeCookies("canshi-theme=dark");
    expect(needsCookieRenewal(readCookie)).toBe(true);
    writeCookies(...reissuedAppearanceCookies(readCookie));
    expect(needsCookieRenewal(readCookie)).toBe(false);

    writeCookies(...changedAppearanceCookies("theme", "light"));

    expect(needsCookieRenewal(readCookie)).toBe(true);
    expect(reissuedAppearanceCookies(readCookie)).toContain(
      "canshi-theme=light; Path=/; Max-Age=34560000; SameSite=Lax",
    );
  });
});

describe("readSavedAppearance", () => {
  it("保存してある設定だけを返す", () => {
    writeCookies("canshi-theme=dark", "canshi-accent=unknown");

    expect(readSavedAppearance(readCookie)).toEqual({ theme: "dark" });
  });
});

describe("applyAppearanceScript", () => {
  it("サーバーが何も付けていない HTML に、保存した設定と既定の値を付ける", () => {
    writeCookies("other=1", "canshi-theme=dark", "canshi-font-size=xlarge");

    expect(runScript()).toEqual({
      theme: "dark",
      accent: "orange",
      contrast: "default",
      fontSize: "xlarge",
    });
  });

  it("知らない値は既定にする", () => {
    writeCookies("canshi-theme=sepia", "canshi-accent=");

    expect(runScript()).toMatchObject({ theme: "system", accent: "orange" });
  });

  it("Cookie を読めないときは、サーバーが付けた値を残す", () => {
    document.documentElement.dataset.theme = "dark";

    expect(runScript()).toMatchObject({ theme: "dark", accent: "orange" });
  });
});

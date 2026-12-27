import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  changedAppearanceCookies,
  reissuedAppearanceCookies,
} from "../domain/cookies";
import { renewCookies } from "./renewCookies";
import { saveAppearance } from "./saveAppearance";

const NAMES = ["canshi-theme", "canshi-accent", "canshi-appearance-issued"];

function writeCookies(cookies: string[]) {
  for (const cookie of cookies) {
    // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API は jsdom にない
    document.cookie = cookie;
  }
}

/** 前の版の、ブラウザからは読めない Cookie（`saved`）を、サーバーが付け直したことにする */
function respondWith(saved: Record<string, string>, meanwhile = () => {}) {
  vi.mocked(fetch).mockImplementation(async () => {
    meanwhile();
    writeCookies(reissuedAppearanceCookies((name) => saved[name]));
    return new Response(null, { status: 204 });
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  Object.assign(document.documentElement.dataset, {
    theme: "system",
    accent: "orange",
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  writeCookies(NAMES.map((name) => `${name}=; Max-Age=0; Path=/`));
});

describe("renewCookies", () => {
  it("付け直してもらった設定を、開いているページに反映する", async () => {
    respondWith({ "canshi-theme": "dark" });

    expect(await renewCookies()).toBe(true);

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.dataset.accent).toBe("orange");
  });

  it("付け直した後は頼まず、設定を変えたらもう一度頼む", async () => {
    respondWith({ "canshi-theme": "dark" });
    await renewCookies();
    expect(await renewCookies()).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);

    writeCookies(changedAppearanceCookies("theme", "light"));

    expect(await renewCookies()).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("応答を待つあいだに変えた設定は、古い値に戻さない", async () => {
    respondWith({ "canshi-theme": "dark" }, () =>
      saveAppearance("theme", "light"),
    );

    await renewCookies();

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.cookie).toContain("canshi-theme=light");
  });

  it("応答を待つあいだに変えて元の表示へ戻した設定も、最後に選んだ値にする", async () => {
    respondWith({ "canshi-theme": "dark" }, () => {
      saveAppearance("theme", "light");
      saveAppearance("theme", "system");
    });

    await renewCookies();

    expect(document.documentElement.dataset.theme).toBe("system");
    expect(document.cookie).toContain("canshi-theme=system");
  });

  it("失敗したら、次に開いたときに頼み直す", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 500 }));

    expect(await renewCookies()).toBe(false);
    expect(document.cookie).not.toContain("canshi-appearance-issued");
  });
});

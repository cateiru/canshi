import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  changedAppearanceCookies,
  reissuedAppearanceCookies,
} from "@/domain/appearance/cookies";
import { migratedTourCookies } from "@/domain/tour/tourCookie";
import { writeTourState } from "@/features/tour/presentation/tourState";
import { renewCookies } from "./renewCookies";
import { saveAppearance } from "./saveAppearance";

const NAMES = [
  "canshi-theme",
  "canshi-accent",
  "canshi-appearance-issued",
  "canshi-guide",
];

function writeCookies(cookies: string[]) {
  for (const cookie of cookies) {
    // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API は jsdom にない
    document.cookie = cookie;
  }
}

/** 前の版の、ブラウザからは読めない Cookie（`saved`）を、サーバーが付け直したことにする */
function respondWith(saved: Record<string, string>, meanwhile = () => {}) {
  vi.mocked(fetch).mockImplementation(async () => {
    // 付け直す値は、頼んだときの Cookie から決まる
    const cookies = [
      ...reissuedAppearanceCookies((name) => saved[name]),
      ...migratedTourCookies((name) => saved[name]),
    ];
    meanwhile();
    writeCookies(cookies);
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

  it("応答を待つあいだにもう一度呼んでも、通信を重ねず、変えた設定を残す", async () => {
    const responds: (() => void)[] = [];
    vi.mocked(fetch).mockImplementation(
      () =>
        new Promise((resolve) => {
          responds.push(() => {
            writeCookies(
              reissuedAppearanceCookies(
                (name) => ({ "canshi-theme": "dark" })[name],
              ),
            );
            resolve(new Response(null, { status: 204 }));
          });
        }),
    );

    // 見た目設定を開き、設定を変え、別のページへ移って戻る
    const first = renewCookies();
    saveAppearance("theme", "light");
    const second = renewCookies();
    // 後から頼んだものの応答が先に届く
    for (const respond of responds.reverse()) {
      respond();
      await new Promise((resolve) => setTimeout(resolve));
    }
    await Promise.all([first, second]);

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.cookie).toContain("canshi-theme=light");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("前の版のガイドの状態を引き継ぐ", async () => {
    // 前に書いた状態は、付け直しを頼んだ後のものではないため、書き直さない
    writeTourState("user-1", "cat");
    respondWith({ "canshi-tour": "user-1:food" });

    await renewCookies();

    expect(document.cookie).toContain("canshi-guide=user-1%3Afood");
  });

  it("応答を待つあいだに進めたガイドは、前の版の状態に戻さない", async () => {
    respondWith({ "canshi-tour": "user-1:food" }, () =>
      writeTourState("user-1", "done"),
    );

    await renewCookies();

    expect(document.cookie).toContain("canshi-guide=user-1%3Adone");
  });

  it("応答を待つあいだにやめたガイドは、もう一度出さない", async () => {
    respondWith({ "canshi-tour": "user-1:food" }, () => {
      writeTourState("user-1", "done");
      writeTourState("user-1", null);
    });

    await renewCookies();

    expect(document.cookie).not.toContain("canshi-guide");
  });

  it("失敗したら、次に開いたときに頼み直す", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 500 }));

    expect(await renewCookies()).toBe(false);
    expect(document.cookie).not.toContain("canshi-appearance-issued");
  });
});

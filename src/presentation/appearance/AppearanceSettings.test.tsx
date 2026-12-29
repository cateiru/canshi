import { fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import type { Appearance } from "@/domain/appearance/preferences";
import { AppearanceSettings } from "./AppearanceSettings";

const COOKIE_NAMES = [
  "canshi-theme",
  "canshi-accent",
  "canshi-contrast",
  "canshi-font-size",
];

/** `<head>` のスクリプトが Cookie から入れた `data-*` のある状態で開く */
function open(appearance: Partial<Appearance> = {}) {
  Object.assign(document.documentElement.dataset, appearance);
  return render(<AppearanceSettings />);
}

describe("AppearanceSettings", () => {
  afterEach(() => {
    for (const name of COOKIE_NAMES) {
      // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API は jsdom にない
      document.cookie = `${name}=; Max-Age=0; Path=/`;
    }
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.accent;
    delete document.documentElement.dataset.contrast;
    delete document.documentElement.dataset.fontSize;
  });

  it("この端末の設定を選択済みで表示する", () => {
    open({
      theme: "system",
      accent: "green",
      contrast: "more",
      fontSize: "large",
    });

    expect(screen.getByRole("radio", { name: "システム" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "ライト" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "グリーン" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "オレンジ" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "上げる" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "大" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "中" })).not.toBeChecked();
    expect(
      screen.getByText(
        "この端末の設定に合わせて、ライトとダークを自動で切り替えます。",
      ),
    ).toBeInTheDocument();
  });

  it("テーマを選ぶと保存し、表示中のページにもすぐ反映する", async () => {
    open({
      theme: "system",
      accent: "orange",
      contrast: "default",
      fontSize: "medium",
    });

    fireEvent.click(screen.getByRole("radio", { name: "ダーク" }));

    expect(
      await screen.findByRole("radio", { name: "ダーク", checked: true }),
    ).toBeInTheDocument();
    expect(document.cookie).toBe("canshi-theme=dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByText("暗い背景で表示します。")).toBeInTheDocument();
  });

  it("アクセントカラーを選ぶと保存し、表示中のページにもすぐ反映する", async () => {
    open({
      theme: "light",
      accent: "orange",
      contrast: "default",
      fontSize: "medium",
    });

    fireEvent.click(screen.getByRole("radio", { name: "パープル" }));

    expect(
      await screen.findByRole("radio", { name: "パープル", checked: true }),
    ).toBeInTheDocument();
    expect(document.cookie).toBe("canshi-accent=purple");
    expect(document.documentElement.dataset.accent).toBe("purple");
  });

  it("コントラストを選ぶと保存し、表示中のページにもすぐ反映する", async () => {
    open({
      theme: "light",
      accent: "orange",
      contrast: "default",
      fontSize: "medium",
    });

    fireEvent.click(screen.getByRole("radio", { name: "上げる" }));

    expect(
      await screen.findByRole("radio", { name: "上げる", checked: true }),
    ).toBeInTheDocument();
    expect(document.cookie).toBe("canshi-contrast=more");
    expect(document.documentElement.dataset.contrast).toBe("more");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("文字サイズを選ぶと保存し、表示中のページにもすぐ反映する", async () => {
    open({
      theme: "light",
      accent: "orange",
      contrast: "default",
      fontSize: "medium",
    });

    fireEvent.click(screen.getByRole("radio", { name: "特大" }));

    expect(
      await screen.findByRole("radio", { name: "特大", checked: true }),
    ).toBeInTheDocument();
    expect(document.cookie).toBe("canshi-font-size=xlarge");
    expect(document.documentElement.dataset.fontSize).toBe("xlarge");
    expect(
      screen.getByText("文字をさらに大きくして、はっきり読めるようにします。"),
    ).toBeInTheDocument();
  });

  it("HTML を作るときは、既定の値を選んでいるように見せない", () => {
    document.documentElement.dataset.theme = "dark";

    expect(renderToString(<AppearanceSettings />)).toMatch(
      /^<div class="[^"]*" data-loading="true" aria-busy="true">/,
    );
  });
});

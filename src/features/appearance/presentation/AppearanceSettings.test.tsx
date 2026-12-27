import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AppearanceSettings } from "./AppearanceSettings";

const COOKIE_NAMES = [
  "canshi-theme",
  "canshi-accent",
  "canshi-contrast",
  "canshi-font-size",
];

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

  it("現在の設定を選択済みで表示する", () => {
    render(
      <AppearanceSettings
        initialAppearance={{
          theme: "system",
          accent: "green",
          contrast: "more",
          fontSize: "large",
        }}
      />,
    );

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

  it("テーマを選ぶと保存し、表示中のページにもすぐ反映する", () => {
    render(
      <AppearanceSettings
        initialAppearance={{
          theme: "system",
          accent: "orange",
          contrast: "default",
          fontSize: "medium",
        }}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "ダーク" }));

    expect(screen.getByRole("radio", { name: "ダーク" })).toBeChecked();
    expect(document.cookie).toBe("canshi-theme=dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByText("暗い背景で表示します。")).toBeInTheDocument();
  });

  it("アクセントカラーを選ぶと保存し、表示中のページにもすぐ反映する", () => {
    render(
      <AppearanceSettings
        initialAppearance={{
          theme: "light",
          accent: "orange",
          contrast: "default",
          fontSize: "medium",
        }}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "パープル" }));

    expect(screen.getByRole("radio", { name: "パープル" })).toBeChecked();
    expect(document.cookie).toBe("canshi-accent=purple");
    expect(document.documentElement.dataset.accent).toBe("purple");
  });

  it("コントラストを選ぶと保存し、表示中のページにもすぐ反映する", () => {
    render(
      <AppearanceSettings
        initialAppearance={{
          theme: "light",
          accent: "orange",
          contrast: "default",
          fontSize: "medium",
        }}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "上げる" }));

    expect(document.cookie).toBe("canshi-contrast=more");
    expect(document.documentElement.dataset.contrast).toBe("more");
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("文字サイズを選ぶと保存し、表示中のページにもすぐ反映する", () => {
    render(
      <AppearanceSettings
        initialAppearance={{
          theme: "light",
          accent: "orange",
          contrast: "default",
          fontSize: "medium",
        }}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "特大" }));

    expect(screen.getByRole("radio", { name: "特大" })).toBeChecked();
    expect(document.cookie).toBe("canshi-font-size=xlarge");
    expect(document.documentElement.dataset.fontSize).toBe("xlarge");
    expect(
      screen.getByText("文字をさらに大きくして、はっきり読めるようにします。"),
    ).toBeInTheDocument();
  });
});

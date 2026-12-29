import { takeSnapshot, test } from "../vrt-snapshot";
import {
  openSelectWithSelection,
  openStory,
  story,
  storyTitle,
} from "./storybook";

// アクセントカラーを使う部品（選択中・押す操作の色、エラーページの数字の塗り）
const ACCENT_STORIES = [
  story("デザイントークン", "Colors"),
  story("操作/Button", "Primary"),
  story("表示/ErrorView", "Not Found"),
  story("操作/SegmentedControl", "Medium"),
  story("フォーム/Checkbox", "Selected"),
  story("フォーム/Radio", "Default"),
  story("フォーム/Slider", "Default"),
  story("ナビゲーション/Tabs", "Default"),
  story("ハイライト/HighlightCard", "All Charts"),
];

// 標準のオレンジは上のライト・ダークで撮れているため除く。--color-accent-strong はライトとダークで
// 値が違うため、両方のテーマで撮る
for (const accent of ["blue", "green", "pink", "purple"] as const) {
  for (const { label, theme } of [
    { label: "ライト", theme: "light" },
    { label: "ダーク", theme: "dark" },
  ] as const) {
    test.describe(`アクセントカラー（${accent}・${label}）`, () => {
      for (const target of ACCENT_STORIES) {
        test(storyTitle(target), async ({ page }, testInfo) => {
          await openStory(page, target, { theme, accent });
          await takeSnapshot(page, testInfo);
        });
      }

      test("Select の候補を開いた見た目", async ({ page }, testInfo) => {
        await openSelectWithSelection(page, { theme, accent });
        await takeSnapshot(page, testInfo, { fullPage: false });
      });
    });
  }
}

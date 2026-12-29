import { takeSnapshot, test } from "../vrt-snapshot";
import { openStory, story, storyTitle } from "./storybook";

// 文字サイズに合わせて、文字・アイコン・チェックボックスなどの目印が拡大縮小する部品
const FONT_SIZE_STORIES = [
  story("デザイントークン", "Text"),
  story("操作/Button", "With Icon"),
  story("操作/DropdownMenu", "Primary"),
  story("フォーム/FormField", "Default"),
  story("フォーム/Select", "Default"),
  story("フォーム/Checkbox", "Default"),
  story("フォーム/Radio", "Default"),
  story("ナビゲーション/MonthNav", "Default"),
  story("ハイライト/HighlightCard", "All Charts"),
];

// 文字サイズの両端と中間を狭い画面で確認する。テーマ・アクセント・コントラストも組み合わせ、
// 文字の拡大と配色の変更が同時に効いた場合を残す
for (const globals of [
  { fontSize: "small", theme: "light", accent: "blue", contrast: "default" },
  { fontSize: "medium", theme: "dark", accent: "green", contrast: "more" },
  { fontSize: "large", theme: "light", accent: "pink", contrast: "more" },
  { fontSize: "xlarge", theme: "dark", accent: "purple", contrast: "more" },
] as const) {
  test.describe(`文字サイズ（${globals.fontSize}）`, () => {
    test.use({ viewport: { width: 320, height: 800 } });

    for (const target of FONT_SIZE_STORIES) {
      test(storyTitle(target), async ({ page }, testInfo) => {
        await openStory(page, target, globals);
        await takeSnapshot(page, testInfo);
      });
    }
  });
}

import { takeSnapshot, test } from "../vrt-snapshot";
import { openStory, story, storyTitle } from "./storybook";

// コントラストを上げると、文字・枠線・入力欄の色が変わる部品
const CONTRAST_STORIES = [
  story("デザイントークン", "Colors"),
  story("操作/Button", "Primary"),
  story("操作/Button", "Secondary"),
  story("表示/Alert", "Info"),
  story("表示/Badge", "All Colors"),
  story("フォーム/FormField", "With Error"),
  story("フォーム/Checkbox", "Default"),
  story("ナビゲーション/Tabs", "Default"),
  story("ハイライト/HighlightCard", "All Charts"),
];

for (const { label, theme } of [
  { label: "ライト・コントラスト上げ", theme: "light" },
  { label: "ダーク・コントラスト上げ", theme: "dark" },
] as const) {
  test.describe(label, () => {
    for (const target of CONTRAST_STORIES) {
      test(storyTitle(target), async ({ page }, testInfo) => {
        await openStory(page, target, { theme, contrast: "more" });
        await takeSnapshot(page, testInfo);
      });
    }
  });
}

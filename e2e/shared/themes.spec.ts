import { takeSnapshot, test } from "../vrt-snapshot";
import { openStory, STORIES, storyTitle } from "./storybook";

for (const { label, theme } of [
  { label: "ライト", theme: "light" },
  { label: "ダーク", theme: "dark" },
] as const) {
  test.describe(label, () => {
    for (const target of STORIES) {
      test(storyTitle(target), async ({ page }, testInfo) => {
        await openStory(page, target, { theme });
        await takeSnapshot(page, testInfo);
      });
    }
  });
}

import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { openSelectWithSelection, openStory, story } from "./storybook";

// 候補・メニューのポップオーバーは表示領域に重ねて開くため、表示領域だけを撮る
test("Select の候補を開いた見た目", async ({ page }, testInfo) => {
  await openSelectWithSelection(page);
  await takeSnapshot(page, testInfo, { fullPage: false });
});

// 吹き出しは文字と背景の色を入れ替えるため、ライト・ダークテーマとも撮る
for (const { label, theme } of [
  { label: "ライト", theme: "light" },
  { label: "ダーク", theme: "dark" },
] as const) {
  test(`HelpTooltip を開いた見た目（${label}）`, async ({ page }, testInfo) => {
    await openStory(page, story("操作/HelpTooltip", "Default"), { theme });
    await page.getByRole("button", { name: "プリセットのヘルプ" }).click();
    await expect(
      page.getByRole("link", { name: "「プリセット」とは？" }),
    ).toBeVisible();
    await takeSnapshot(page, testInfo, { fullPage: false });
  });
}

test("DropdownMenu を開いた見た目", async ({ page }, testInfo) => {
  await openStory(page, story("操作/DropdownMenu", "Primary"));
  await page.getByRole("button", { name: "追加する" }).click();
  await page.getByRole("menuitem", { name: "家を作る" }).hover();
  await takeSnapshot(page, testInfo, { fullPage: false });
});

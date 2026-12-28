import { expect, takeSnapshot, test } from "../vrt-snapshot";
import { pressUntilVisible, showFixedText } from "./helpers";

// どの記録にも e2e/fixtures/vrt-seed.sql の保存済みの値を使う。
const CAT_PATH = "/cats/vrt-cat-populated";
const EDITABLE_RECORDS = [
  { label: "体重記録", path: "weight-records", id: "vrt-weight-1" },
  { label: "ごはん記録", path: "feeding-records", id: "vrt-feeding-1" },
  { label: "うんち記録", path: "poop-records", id: "vrt-poop-1" },
  { label: "嘔吐記録", path: "vomit-records", id: "vrt-vomit-1" },
  { label: "水の記録", path: "water-records", id: "vrt-water-1" },
  { label: "シャンプー記録", path: "shampoo-records", id: "vrt-shampoo-1" },
  { label: "ブラッシング記録", path: "brushing-records", id: "vrt-brushing-1" },
  { label: "症状記録", path: "symptoms", id: "vrt-symptom-1" },
  { label: "通院記録", path: "hospital-visits", id: "vrt-hospital-1" },
  {
    label: "支出記録",
    path: "expenses",
    id: "vrt-expense-1",
    listQuery: "?ym=2024-06",
  },
  { label: "メモ", path: "memo-records", id: "vrt-memo-1" },
  { label: "服薬予定", path: "medications", id: "vrt-med-1" },
  { label: "投薬実績", path: "medications/vrt-med-1/doses", id: "vrt-dose-1" },
  {
    label: "掃除記録",
    path: "cleaning/targets/vrt-clean-target-1/records",
    id: "vrt-clean-record-1",
    editHeading: "トイレ掃除の記録を編集する",
  },
];

for (const {
  label,
  path,
  id,
  editHeading,
  listQuery = "",
} of EDITABLE_RECORDS) {
  const listPath = `${CAT_PATH}/${path}`;
  const editPath = `${listPath}/${id}/edit`;

  test(`${label}の編集ページの見た目`, async ({ page }, testInfo) => {
    await page.goto(editPath);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: editHeading ?? `${label}を編集する`,
      }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "更新する" })).toBeVisible();
    await takeSnapshot(page, testInfo);
  });

  test(`${label}の削除ダイアログの見た目`, async ({ page }, testInfo) => {
    await page.goto(`${listPath}${listQuery}`);
    const record = page.getByRole("article").filter({
      has: page.locator(`a[href="${editPath}"]`),
    });
    // グラフのまとまりは、開いた高さを空けてから折りたたむ。その前に押すと、押したときのスクロールの位置が変わる
    await expect(record).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await pressUntilVisible(
      record.getByRole("button", { name: "削除する", exact: true }),
      page.getByRole("dialog", { name: `${label}の削除` }),
    );
    // 「前回のシャンプーから◯日経過」は撮影日で変わるため、固定の値に揃える（一覧の撮影と同じ値）
    const elapsedDays = page.locator('[class*="elapsed"] strong');
    if ((await elapsedDays.count()) > 0) {
      await showFixedText(elapsedDays, "836");
    }
    await takeSnapshot(page, testInfo, { fullPage: false });
  });
}

test("ごはん記録の編集ページ（あいまいモード）の見た目", async ({
  page,
}, testInfo) => {
  await page.goto(
    "/cats/vrt-cat-approximate/feeding-records/vrt-feeding-approximate-1/edit",
  );
  await expect(
    page.getByRole("heading", { name: "VRTあいまい猫のごはん記録を編集する" }),
  ).toBeVisible();
  await expect(
    page.getByRole("radiogroup", { name: "与えた量" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("メモの編集ページ（日付なし）の見た目", async ({ page }, testInfo) => {
  await page.goto(`${CAT_PATH}/memo-records/vrt-memo-2/edit`);
  await expect(
    page.getByRole("heading", { name: "VRTテスト猫のメモを編集する" }),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "日付を残す" }),
  ).not.toBeChecked();
  await expect(
    page.getByText("日付を残さないメモは、タイムラインには表示されません。"),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

const CLEANING_TARGET_EDIT = `${CAT_PATH}/cleaning/targets/vrt-clean-target-1/edit`;

test("掃除対象の編集ページの見た目", async ({ page }, testInfo) => {
  await page.goto(CLEANING_TARGET_EDIT);
  await expect(
    page.getByRole("heading", { name: "トイレ掃除を編集する" }),
  ).toBeVisible();
  await takeSnapshot(page, testInfo);
});

test("掃除対象の削除ダイアログの見た目", async ({ page }, testInfo) => {
  await page.goto(CLEANING_TARGET_EDIT);
  await pressUntilVisible(
    page.getByRole("button", { name: "削除する", exact: true }),
    page.getByRole("dialog", { name: "掃除対象の削除" }),
  );
  await takeSnapshot(page, testInfo, { fullPage: false });
});

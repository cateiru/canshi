import type { Page } from "@playwright/test";
import { expect, takeSnapshot, test } from "../vrt-snapshot";

// 管理画面（packages/admin）のビジュアルリグレッションテスト (reg-suit)。
//
// メインアプリの VRT と同じ固定フィクスチャ (e2e/fixtures/vrt-seed.sql) を使う。ローカルで
// 実行する場合は `pnpm db:migrate:local && pnpm vrt:seed` を先に実行しておくこと
// （VRT のワークフローの vrt-admin ジョブでは自動的に実行される）。ローカルの D1 に e2e などで作った
// データが残っていると、その分も一覧に表示される。
//
// 書き込み（ログアウトさせる・メンバーの追加・削除・共通のごはん商品の登録・お問い合わせへの返信と解決済みにする操作・お知らせの送信など）はデータを変えてしまうため実行せず、
// 結果の表示は、書き込みのあとに移動する URL のクエリで再現する（packages/admin/src/client/App.tsx）。
// 画面は React の SPA で、データは開いてから API で読み込むため、読み込み中の表示（aria-busy）が
// 消えるのを待ってから撮る

/** `path` を開き、API からの読み込みが終わるまで待つ */
export async function openAdminPage(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

/** heading はページの見出し（省略すると title） */
type AdminPage = { title: string; path: string; heading?: string };

export function testAdminPages(pages: AdminPage[]) {
  for (const viewport of [
    { name: "PC", width: 1280, height: 800 },
    // 表は狭い画面でも縮めず横にスクロールさせるため、スマートフォンの幅でも撮る
    { name: "スマートフォン", width: 390, height: 844 },
  ]) {
    test.describe(viewport.name, () => {
      test.use({
        viewport: { width: viewport.width, height: viewport.height },
      });

      for (const page of pages) {
        test(`${page.title}の見た目`, async ({
          page: browserPage,
        }, testInfo) => {
          await openAdminPage(browserPage, page.path);
          await expect(
            browserPage.getByRole("heading", {
              level: 2,
              name: page.heading ?? page.title,
            }),
          ).toBeVisible();
          await takeSnapshot(browserPage, testInfo);
        });
      }
    });
  }
}

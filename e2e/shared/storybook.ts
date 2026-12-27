import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

// 共通のパッケージ（packages/shared）のビジュアルリグレッションテスト (reg-suit)。
//
// `pnpm --filter @canshi/shared build-storybook` でビルドした Storybook（storybook-static）を配信し、
// ストーリーを 1 つずつ開いて撮る。撮るストーリーは storybook-static/index.json から読むため、
// ストーリーを足すと自動で撮影の対象になる。`pnpm vrt:shared` はビルドしてから実行する。
//
// - すべてのストーリーを、ライト・ダークテーマで撮る
// - コントラスト・アクセントカラー・文字サイズは組み合わせが多いため、それぞれの設定が効く部品の
//   ストーリーで代表して撮る
// - Select・DropdownMenu・HelpTooltip は、候補・メニュー・吹き出しを開いた見た目も撮る
//
// 見た目設定は、Storybook のツールバーと同じ globals（.storybook/preview.tsx）を URL で渡して切り替える。
// 実行するたびに見た目が変わるストーリー（紙吹雪など）は、ストーリーに `no-vrt` タグを付けて除く

const STORYBOOK_INDEX = path.join(
  process.cwd(),
  "packages/shared/storybook-static/index.json",
);

type StoryIndexEntry = {
  type: "story" | "docs";
  id: string;
  title: string;
  name: string;
  tags?: string[];
};

type Story = Pick<StoryIndexEntry, "id" | "title" | "name">;

function readStories(): Story[] {
  let raw: string;
  try {
    raw = readFileSync(STORYBOOK_INDEX, "utf8");
  } catch {
    throw new Error(
      `${STORYBOOK_INDEX} がありません。先に \`pnpm --filter @canshi/shared build-storybook\` で Storybook をビルドしてください（\`pnpm vrt:shared\` はビルドしてから実行します）`,
    );
  }
  const index = JSON.parse(raw) as {
    entries: Record<string, StoryIndexEntry>;
  };
  return Object.values(index.entries)
    .filter(
      (entry) => entry.type === "story" && !entry.tags?.includes("no-vrt"),
    )
    .map(({ id, title, name }) => ({ id, title, name }));
}

export const STORIES = readStories();

/** `title`（`フォーム/Select` など）と `name`（`Default` など）でストーリーを探す */
export function story(title: string, name: string): Story {
  const found = STORIES.find(
    (entry) => entry.title === title && entry.name === name,
  );
  if (!found) {
    throw new Error(`ストーリー「${title} ${name}」が見つかりません`);
  }
  return found;
}

type Globals = {
  theme?: "light" | "dark";
  accent?: "orange" | "blue" | "green" | "pink" | "purple";
  contrast?: "default" | "more";
  fontSize?: "small" | "medium" | "large" | "xlarge";
};

function storyUrl({ id }: Story, globals: Globals = {}): string {
  const params = new URLSearchParams({ id, viewMode: "story" });
  const entries = Object.entries(globals);
  if (entries.length > 0) {
    params.set(
      "globals",
      entries.map(([key, value]) => `${key}:${value}`).join(";"),
    );
  }
  return `/iframe.html?${params.toString()}`;
}

/** ストーリーを開き、描画・フォント・画像の読み込みが終わるまで待つ */
export async function openStory(
  page: Page,
  target: Story,
  globals: Globals = {},
) {
  await page.goto(storyUrl(target, globals));
  // Storybook は描画が終わると body に sb-show-main を付ける（エラーのときは sb-show-errordisplay）
  await expect(page.locator("body")).toHaveClass(/\bsb-show-main\b/);
  for (const [key, value] of Object.entries(globals)) {
    const attribute = key === "fontSize" ? "data-font-size" : `data-${key}`;
    await expect(page.locator("html")).toHaveAttribute(attribute, value);
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from(document.images, (image) =>
        image.decode().catch(() => undefined),
      ),
    );
  });
}

export function storyTitle({ title, name }: Story): string {
  return `${title} ${name}`;
}

// Select の候補を開き、選択中・hover 中・未選択の候補が並んだ状態にする。
// 一度「みけ」を選んでから開き直し、「くろ」にマウスを乗せる
export async function openSelectWithSelection(
  page: Page,
  globals: Globals = {},
) {
  await openStory(page, story("フォーム/Select", "Default"), globals);
  const trigger = page.getByRole("button", { name: /ねこ/ });
  await trigger.click();
  await page.getByRole("option", { name: "みけ" }).click();
  await expect(trigger).toContainText("みけ");
  await trigger.click();
  await expect(page.getByRole("option", { name: "みけ" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.getByRole("option", { name: "くろ" }).hover();
}

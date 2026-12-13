import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "astro";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// LP をビルドし、書き出した HTML などを確かめる。SEO のためのタグ・JavaScript を読み込まないこと・
// 参照するファイルが書き出されていることを、ページを足したり依存を上げたりしたときに確かめる

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

let outDir: string;

beforeAll(async () => {
  // Astro はビルドの途中のファイルを rename で出力先へ移すため、別のファイルシステムになりうる
  // OS の一時ディレクトリではなく、パッケージの中に書き出す
  const cacheDir = path.join(ROOT, "node_modules/.cache");
  mkdirSync(cacheDir, { recursive: true });
  outDir = mkdtempSync(path.join(cacheDir, "build-test-"));
  await build({ root: ROOT, outDir, logLevel: "error" });
});

afterAll(() => {
  rmSync(outDir, { recursive: true, force: true });
});

function readOutput(file: string): string {
  return readFileSync(path.join(outDir, file), "utf8");
}

/** HTML の中の、同じ属性名の値をすべて取り出す（`attribute="value"` の形だけを見る） */
function attributeValues(html: string, attribute: string): string[] {
  return [...html.matchAll(new RegExp(`\\s${attribute}="([^"]*)"`, "g"))].map(
    (match) => match[1],
  );
}

/** `<meta property="og:title" content="...">` などの content を読む */
function metaContent(html: string, key: string): string | undefined {
  const match = html.match(
    new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`),
  );
  return match?.[1];
}

const PAGES = ["index.html", "404.html"];

describe("トップページ（index.html）", () => {
  it("検索結果・SNS で使うタイトル・説明・URL・画像を出す", () => {
    const html = readOutput("index.html");

    expect(html).toContain('<html lang="ja"');
    expect(html).toMatch(/<title>CANSHI（キャンシ）｜[^<]+<\/title>/);
    expect(metaContent(html, "description")).toMatch(/^CANSHI（キャンシ）は/);
    expect(html).toContain(
      '<link rel="canonical" href="https://about.canshi.app/">',
    );
    expect(metaContent(html, "og:url")).toBe("https://about.canshi.app/");
    expect(metaContent(html, "og:title")).toBe(
      html.match(/<title>([^<]+)<\/title>/)?.[1],
    );
    expect(metaContent(html, "og:image")).toMatch(
      /^https:\/\/about\.canshi\.app\/_astro\/opengraph-image\.[\w-]+\.png$/,
    );
    expect(metaContent(html, "twitter:card")).toBe("summary_large_image");
    expect(html).not.toContain('name="robots"');
  });

  it("サイト名の JSON-LD（WebSite）を出す", () => {
    const html = readOutput("index.html");
    const json = html.match(
      /<script type="application\/ld\+json">([^<]*)<\/script>/,
    )?.[1];

    expect(json).toBeDefined();
    expect(JSON.parse(json ?? "")).toMatchObject({
      "@type": "WebSite",
      name: "CANSHI",
      url: "https://about.canshi.app/",
    });
  });

  it("画像に代替テキストと大きさを付け、最初の画面のスクリーンショットだけを先に読み込む", () => {
    const html = readOutput("index.html");
    const images = [...html.matchAll(/<img\b[^>]*>/g)].map((match) => match[0]);

    expect(images.length).toBeGreaterThan(1);
    for (const image of images) {
      // 装飾の画像（ロゴ）は alt="" にする
      expect(image, image).toMatch(/\salt="/);
      // レイアウトがずれないよう、読み込む前から大きさを決める
      expect(image, image).toMatch(/\swidth="\d+"/);
      expect(image, image).toMatch(/\sheight="\d+"/);
    }
    const screenshots = images.filter((image) => image.includes(".webp"));
    expect(
      screenshots.filter((image) => /fetchpriority="high"/i.test(image)),
    ).toHaveLength(1);
    expect(
      screenshots.filter((image) => image.includes('loading="lazy"')),
    ).toHaveLength(screenshots.length - 1);
  });
});

describe("404 のページ（404.html）", () => {
  it("検索結果に出さず、canonical を出さない", () => {
    const html = readOutput("404.html");

    expect(metaContent(html, "robots")).toBe("noindex");
    expect(html).not.toContain('rel="canonical"');
    expect(html).toContain("ページが見つかりません");
  });

  it("メインアプリの 404 と同じ数字のイラストを、main を入れ子にせずに出す", () => {
    const html = readOutput("404.html");

    expect(html.match(/<main\b/g)).toHaveLength(1);
    expect(html).toMatch(/<main\b[^>]*><svg\b[^>]*aria-hidden="true"/);
  });
});

describe.each(PAGES)("%s", (page) => {
  it("JavaScript を読み込まず、実行するスクリプトを持たない", () => {
    const html = readOutput(page);
    const scripts = [...html.matchAll(/<script\b([^>]*)>/g)].map(
      (match) => match[1],
    );

    // JSON-LD（実行されない）以外の script 要素を持たない
    expect(
      scripts.filter(
        (attributes) => !/type="application\/ld\+json"/.test(attributes),
      ),
    ).toEqual([]);
    expect(
      attributeValues(html, "href").filter((href) => href.endsWith(".js")),
    ).toEqual([]);
  });

  it("Content-Security-Policy に合わせ、インラインのスタイルを持たない", () => {
    const html = readOutput(page);

    expect(html).not.toMatch(/<style\b/);
    expect(html).not.toMatch(/\sstyle="/);
  });

  it("同じオリジンの参照先（CSS・画像・リンク）がすべて書き出されている", () => {
    const html = readOutput(page);
    const references = [
      ...attributeValues(html, "href"),
      ...attributeValues(html, "src"),
    ].filter((url) => url.startsWith("/"));

    expect(references.length).toBeGreaterThan(0);
    for (const reference of references) {
      const file = reference.endsWith("/")
        ? `${reference}index.html`
        : reference;
      expect(existsSync(path.join(outDir, file)), reference).toBe(true);
    }
  });
});

describe("robots.txt・sitemap.xml・_headers", () => {
  it("robots.txt で sitemap.xml の絶対 URL を伝える", () => {
    expect(readOutput("robots.txt")).toContain(
      "Sitemap: https://about.canshi.app/sitemap.xml",
    );
  });

  it("sitemap.xml にトップページを載せ、404 は載せない", () => {
    const sitemap = readOutput("sitemap.xml");

    expect(sitemap).toContain("<loc>https://about.canshi.app/</loc>");
    expect(sitemap).not.toContain("404");
  });

  it("_headers を書き出し、Content-Security-Policy でスクリプトを禁止する", () => {
    expect(readOutput("_headers")).toMatch(
      /Content-Security-Policy: [^\n]*script-src 'none'/,
    );
  });
});

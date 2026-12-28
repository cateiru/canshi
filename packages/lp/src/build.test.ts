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
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  BEACON_ENDPOINT_ORIGIN,
  BEACON_SCRIPT_URL,
  beaconConfig,
} from "./analytics/beacon";

// LP をビルドし、書き出した HTML などを確かめる。SEO のためのタグ・アクセス解析のほかに JavaScript を
// 読み込まないこと・参照するファイルが書き出されていることを、ページを足したり依存を上げたりしたときに確かめる

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// 実在しないサイトのトークン
const TOKEN = "0123456789abcdef0123456789abcdef";

let outDir: string;
/** アクセス解析のトークンを渡した、本番と同じビルドの出力先 */
let analyticsOutDir: string;

async function buildTo(token: string | undefined): Promise<string> {
  // Astro はビルドの途中のファイルを rename で出力先へ移すため、別のファイルシステムになりうる
  // OS の一時ディレクトリではなく、パッケージの中に書き出す
  const cacheDir = path.join(ROOT, "node_modules/.cache");
  mkdirSync(cacheDir, { recursive: true });
  const dir = mkdtempSync(path.join(cacheDir, "build-test-"));
  vi.stubEnv("WEB_ANALYTICS_TOKEN", token);
  await build({ root: ROOT, outDir: dir, logLevel: "error" });
  vi.unstubAllEnvs();
  return dir;
}

beforeAll(async () => {
  // process.env を変えてビルドするため、並べずに 1 つずつ行う
  outDir = await buildTo(undefined);
  analyticsOutDir = await buildTo(TOKEN);
});

afterAll(() => {
  for (const dir of [outDir, analyticsOutDir]) {
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

function readOutput(file: string, dir = outDir): string {
  return readFileSync(path.join(dir, file), "utf8");
}

/** 実行する script 要素の属性。JSON-LD（実行されない）は除く */
function executableScripts(html: string): string[] {
  return [...html.matchAll(/<script\b([^>]*)>/g)]
    .map((match) => match[1])
    .filter((attributes) => !/type="application\/ld\+json"/.test(attributes));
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
  it("トークンを渡さないビルド（プレビュー・VRT など）では、JavaScript を読み込まない", () => {
    const html = readOutput(page);

    expect(executableScripts(html)).toEqual([]);
    expect(html).not.toContain("cloudflareinsights.com");
    expect(
      attributeValues(html, "href").filter((href) => href.endsWith(".js")),
    ).toEqual([]);
  });

  it("トークンを渡したビルド（本番）では、アクセス解析のビーコンだけを読み込む", () => {
    const scripts = executableScripts(readOutput(page, analyticsOutDir));

    expect(scripts).toHaveLength(1);
    expect(scripts[0]).toContain('type="module"');
    expect(scripts[0]).toContain(`src="${BEACON_SCRIPT_URL}"`);
    const config = scripts[0].match(/data-cf-beacon="([^"]*)"/)?.[1];
    expect(config?.replaceAll("&quot;", '"')).toBe(beaconConfig(TOKEN));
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

  it("_headers を書き出し、Content-Security-Policy でアクセス解析のほかのスクリプトと通信を禁止する", () => {
    const policy = readOutput("_headers").match(
      /Content-Security-Policy: ([^\n]*)/,
    )?.[1];
    const directives = policy?.split("; ");

    expect(directives).toContain("default-src 'self'");
    expect(directives).toContain(`script-src ${BEACON_SCRIPT_URL}`);
    expect(directives).toContain(`connect-src ${BEACON_ENDPOINT_ORIGIN}`);
  });
});

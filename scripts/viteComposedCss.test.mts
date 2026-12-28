// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build, type Rolldown } from "vite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { composedCss } from "./viteComposedCss.mts";

/** 部品（Card）の上書き（Reply）の後に、同じ CSS を取り込む画面（Page）を読み込む */
const FILES = {
  "main.js": `
    import card from "./ui/Card.module.css";
    import reply from "./Reply.module.css";
    import page from "./pages/Page.module.css";
    document.body.className = [card.card, reply.reply, page.page].join(" ");
  `,
  "ui/Card.module.css": ".card { color: red; user-select: none; }",
  "Reply.module.css": ".reply { color: blue; }",
  "Layout.module.css": ".layout { margin: 1px; }",
  "pages/Page.module.css": `
    .page { composes: card from "../ui/Card.module.css"; padding: 2px; }
    .other { composes: layout from '../Layout.module.css'; }
  `,
};

describe("composedCss", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "composed-css-"));
    for (const [name, content] of Object.entries(FILES)) {
      await mkdir(path.dirname(path.join(root, name)), { recursive: true });
      await writeFile(path.join(root, name), content);
    }
  });

  afterEach(() => rm(root, { recursive: true, force: true }));

  async function buildCss(plugins: ReturnType<typeof composedCss>) {
    const { output } = (await build({
      root,
      configFile: false,
      logLevel: "silent",
      plugins,
      build: {
        write: false,
        minify: false,
        cssCodeSplit: false,
        rolldownOptions: { input: path.join(root, "main.js") },
      },
    })) as Rolldown.RolldownOutput;
    const asset = output.find(({ fileName }) => fileName.endsWith(".css"));
    return asset?.type === "asset" ? String(asset.source) : "";
  }

  const count = (css: string, text: string) => css.split(text).length - 1;

  it("取り込む CSS を写さず、上書きする CSS より前に 1 度だけ出す", async () => {
    const css = await buildCss(composedCss());

    expect(count(css, "color: red")).toBe(1);
    expect(css.indexOf("color: red")).toBeLessThan(css.indexOf("color: blue"));
  });

  it("composes だけから使う CSS も、取り込む側より前に出す", async () => {
    const css = await buildCss(composedCss());

    expect(count(css, "margin: 1px")).toBe(1);
    expect(css.indexOf("margin: 1px")).toBeLessThan(
      css.indexOf("padding: 2px"),
    );
  });

  it("postcss.config.mjs と同じく、ブラウザごとの接頭辞を付ける", async () => {
    expect(await buildCss(composedCss())).toContain("-webkit-user-select");
  });

  // Vite が写さなくなったら、このプラグインは要らない
  it("プラグインがないと、写しが上書きする CSS の後にも出る", async () => {
    const css = await buildCss([]);

    expect(count(css, "color: red")).toBe(2);
    expect(css.lastIndexOf("color: red")).toBeGreaterThan(
      css.indexOf("color: blue"),
    );
  });
});

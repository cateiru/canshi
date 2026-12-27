import autoprefixer from "autoprefixer";
import type { Plugin } from "vite";

const COMPOSES_FROM = /\bcomposes\s*:[^;}]*?\sfrom\s+(["'])(.+?)\1/g;

/**
 * `composes: … from "…"` で取り込む CSS を、1 つのモジュールとして読み込ませる Vite のプラグイン。
 *
 * Vite は、取り込む側の CSS ごとに、取り込む CSS を写す。写しは読み込む順のあちこちに入り、最後の写しが、それより前の
 * 上書き（部品に渡す `className` など）を打ち消す。写しを捨て、代わりに取り込む CSS を import すると、CSS は
 * 1 つだけになり、必ず取り込む側・上書きする側より先に並ぶ
 */
export function composedCss(): Plugin[] {
  const composedBy = new Map<string, string[]>();
  return [
    {
      name: "canshi:composed-css:scan",
      enforce: "pre",
      config: () => ({
        css: {
          postcss: {
            plugins: [
              // ここで指定すると postcss.config.mjs は読まれないため、同じものを並べる
              autoprefixer(),
              {
                postcssPlugin: "canshi:drop-composed-css",
                // CSS Modules の処理が写しを入れるのは OnceExit で、それより後に動く
                OnceExit(root, { result }) {
                  root.each((node) => {
                    const file = node.source?.input.file;
                    if (
                      file?.endsWith(".module.css") &&
                      file !== result.opts.from
                    ) {
                      node.remove();
                    }
                  });
                },
              },
            ],
          },
        },
      }),
      transform: {
        filter: { id: /\.module\.css$/ },
        handler(code, id) {
          const files = Array.from(
            code.matchAll(COMPOSES_FROM),
            (match) => match[2],
          );
          composedBy.set(id, [...new Set(files)]);
        },
      },
    },
    {
      name: "canshi:composed-css:import",
      enforce: "post",
      transform: {
        filter: { id: /\.module\.css$/ },
        handler(code, id) {
          const imports = (composedBy.get(id) ?? []).map(
            (file) => `import ${JSON.stringify(file)};`,
          );
          return {
            code: `${imports.join("")}${code}`,
            map: null,
            // CSS Modules は、値を使わない import だけでは読み込まれず、捨てられるため
            moduleSideEffects: "no-treeshake",
          };
        },
      },
    },
  ];
}

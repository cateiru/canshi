import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join } from "node:path";
import type { Plugin } from "vite";

/** 配信する URL のディレクトリ。`src/features/api/presentation/graphiqlPage.ts` から読む */
const BASE = "/graphiql";

const PACKAGE = "@graphql-yoga/graphiql/package.json";
const DIRECTORY = dirname(createRequire(import.meta.url).resolve(PACKAGE));

/** 配信するファイル。パッケージには、同じ中身の別の形式（`*.es.js`）もあるため、使うものだけを挙げる */
const FILES = {
  "graphiql.css": "dist/graphiql.css",
  "yoga-graphiql.umd.js": "dist/yoga-graphiql.umd.js",
  "editor.worker.js": "dist/monacoeditorwork/editor.worker.bundle.js",
  "graphql.worker.js": "dist/monacoeditorwork/graphql.worker..bundle.js",
  "json.worker.js": "dist/monacoeditorwork/json.worker.bundle.js",
  LICENSE: "LICENSE",
};

const CONTENT_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

/**
 * GraphiQL のファイルを、パッケージからそのまま `/graphiql/*` で配信する Vite のプラグイン。
 *
 * Yoga の GraphiQL は、外部の CDN（unpkg）からスクリプトを読む。CANSHI と同じオリジンで動くため、外から読まずに
 * 自分のサイトから配信する。画面のバンドルに入れないのは、CSS を 1 つにまとめていて（`vite.config.mts`）、
 * GraphiQL を開かない人にも読み込ませることになるため
 */
export function graphiql(): Plugin {
  return {
    name: "canshi:graphiql",
    configureServer(server) {
      server.middlewares.use(BASE, (request, response, next) => {
        const name = (request.url ?? "").split("?")[0].slice(1);
        if (!isFileName(name)) {
          next();
          return;
        }
        response.setHeader(
          "Content-Type",
          CONTENT_TYPES[extname(name)] ?? "text/plain; charset=utf-8",
        );
        response.end(readFile(name));
      });
    },
    generateBundle() {
      if (this.environment.name !== "client") {
        return;
      }
      for (const name of Object.keys(FILES).filter(isFileName)) {
        this.emitFile({
          type: "asset",
          fileName: `${BASE.slice(1)}/${name}`,
          source: readFile(name),
        });
      }
    },
  };
}

function isFileName(name: string): name is keyof typeof FILES {
  return Object.hasOwn(FILES, name);
}

function readFile(name: keyof typeof FILES) {
  return readFileSync(join(DIRECTORY, FILES[name]));
}

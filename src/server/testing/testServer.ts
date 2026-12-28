import { Hono } from "hono";
import type { ServerApp, ServerEnv } from "../types";

export const TEST_ORIGIN = "https://canshi.test";

/** 機能の経路（`defineXxxRoutes`）だけを動かす、テスト用のサーバー。`env` には、使うバインディングだけを渡す */
export function createTestServer(
  defineRoutes: (app: ServerApp) => void,
  env: Partial<Record<keyof Env, unknown>>,
) {
  const app = new Hono<ServerEnv>();
  defineRoutes(app);
  const deferred: Promise<unknown>[] = [];
  const ctx = {
    waitUntil: (task: Promise<unknown>) => {
      deferred.push(task);
    },
  } as unknown as ExecutionContext;
  return {
    request: async (path: string, init?: RequestInit) =>
      app.fetch(new Request(`${TEST_ORIGIN}${path}`, init), env, ctx),
    /** 応答を返した後の処理が終わるまで待つ */
    settle: async () => {
      await Promise.all(deferred.splice(0));
    },
  };
}

/** 応答の `Set-Cookie` のうち、指定した名前のもの。なければ undefined。消すときは `value` が空になる */
export function setCookieOf(response: Response, name: string) {
  const [cookie] = response.headers
    .getSetCookie()
    .map((line) => line.split("; "))
    .filter(([pair]) => pair.startsWith(`${name}=`));
  if (!cookie) {
    return undefined;
  }
  const [pair, ...attributes] = cookie;
  return {
    value: decodeURIComponent(pair.slice(name.length + 1)),
    attributes,
  };
}

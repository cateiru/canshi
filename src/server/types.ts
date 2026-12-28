import type { Hono } from "hono";
import type { User } from "@/db/schema";

export type ServerEnv = {
  Bindings: Env;
  Variables: {
    /** ログイン中のユーザー。`requireSession` を通した経路だけで読める */
    user: User;
  };
};

/** 画面以外の応答（API・写真の配信・ログインなど）を返すサーバー。`./app.ts` で組み立てる */
export type ServerApp = Hono<ServerEnv>;

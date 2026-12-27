import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

/**
 * D1 のバインディング（`env.DB`）から Drizzle のインスタンスを作る。Next.js の外（Workflow・AI との接続など）でも
 * 同じ関数を使えるよう、D1 は必ず呼び出し元から引数で受け取る
 */
export function getDb(d1: D1Database) {
  return drizzle(d1, { schema });
}

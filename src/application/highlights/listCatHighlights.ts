import { evaluateHighlights } from "@/domain/highlights";
import type { ShownHighlight } from "@/domain/highlights/highlight";
import {
  listHighlightCaches,
  saveHighlightCaches,
} from "@/infrastructure/highlights/cache";
import { listHighlightSources } from "@/infrastructure/highlights/queries";
import type { Defer } from "@/shared/defer";
import { logError } from "@/shared/logError";

type Options = {
  /** 記録の日時と同じ naive UTC の今（`getNaiveUtcNow`） */
  now: Date;
  /** Worker の版の ID。なければ、残しておいたものを使わずに求め、残しもしない */
  appVersion: string | undefined;
  /** 応答を返した後に行う処理の登録。求めたものを残すのに使う */
  defer: Defer;
};

/**
 * 猫の ID → 見せたい順に並べた、すべてのハイライト。前に求めたものが使えればそれを返し、使えない猫だけ、もとの記録を
 * 読んで求める。猫を参照できるかは呼び出し元で確かめる。確かめた後に削除された猫は含まない
 */
export async function listCatHighlights(
  catIds: readonly string[],
  { now, appVersion, defer }: Options,
  d1: D1Database,
): Promise<Map<string, readonly ShownHighlight[]>> {
  const highlightsByCat = new Map<string, readonly ShownHighlight[]>(
    appVersion
      ? await listHighlightCaches(catIds, { appVersion, now }, d1)
      : [],
  );
  const missingIds = catIds.filter((catId) => !highlightsByCat.has(catId));
  if (missingIds.length === 0) {
    return highlightsByCat;
  }
  const caches: Parameters<typeof saveHighlightCaches>[0][number][] = [];
  for (const [catId, { cat, revision, sources }] of await listHighlightSources(
    missingIds,
    now,
    d1,
  )) {
    let isComplete = true;
    const { highlights, validUntil } = evaluateHighlights(
      cat,
      sources,
      now,
      (error, kinds) => {
        isComplete = false;
        logError("ハイライトの一部を求められませんでした", error, {
          catId,
          kinds,
        });
      },
    );
    highlightsByCat.set(catId, highlights);
    // 欠けたまま残すと、不具合が一時的なものでも、日付が変わるまで欠けたままになる
    if (appVersion && isComplete) {
      caches.push({
        catId,
        revision,
        appVersion,
        expiresAt: validUntil,
        highlights,
      });
    }
  }
  if (caches.length > 0) {
    defer(() => saveHighlightCaches(caches, d1));
  }
  return highlightsByCat;
}

// VRT（.github/workflows/vrt.yml）で、撮った画像を比べる元のコミットを選ぶ。
//
// PR では、見た目に関わるファイルを変えた種類の VRT だけを実行するため、どのコミットにも画像があるとは
// 限らない。git の履歴だけで選ぶと、画像のないコミットを選んで「すべて新規」になり、何も比べずに成功する。
// ここでは、画像があることを確かめながら履歴をさかのぼる。

/** git を実行して、標準出力を返す。失敗したら例外を投げる */
export type Git = (...args: string[]) => string;

/** さかのぼるコミットの数の上限（first-parent で数える） */
const MAX_COMMITS = 200;

/**
 * 比べる元の候補を、近い順に返す。今のコミット（HEAD）を撮ったものとする。
 *
 * - PR（base あり）: ベースのブランチのコミット base との分岐点から、第 1 親をたどる。PR 自身の前のコミットは、
 *   比べても PR 全体の変化がわからないため、候補にしない
 * - main への push: ひとつ前のコミットから、第 1 親をたどる
 *
 * マージコミットと、取り込んだブランチの先頭（第 2 親）の中身が同じときは、第 2 親も候補にする。撮った画像も同じに
 * なるため。続けてマージしたときに、前のコミットの VRT がまだ終わっていなくても比べられる。main へ push した
 * コミット自身の第 2 親も同じで、PR で確かめ終わった変化を、マージした後の main でもう一度差分にしない。
 */
export function* baselineCandidates(
  git: Git,
  base?: string,
): Generator<string> {
  const log = git(
    "log",
    "--first-parent",
    `--max-count=${MAX_COMMITS}`,
    "--format=%H %T %P",
    base ? git("merge-base", "HEAD", base).trim() : "HEAD",
  );
  for (const [index, line] of log.trim().split("\n").entries()) {
    const [commit, tree, , merged] = line.split(" ");
    // main への push で最初に出てくるのは、今撮ったコミット自身
    if (base || index > 0) {
      yield commit;
    }
    if (merged && git("rev-parse", `${merged}^{tree}`).trim() === tree) {
      yield merged;
    }
  }
}

/** 画像がある、いちばん近い候補を返す。なければ null */
export async function findBaseline(
  candidates: Iterable<string>,
  hasSnapshot: (commit: string) => Promise<boolean>,
): Promise<string | null> {
  for (const commit of candidates) {
    if (await hasSnapshot(commit)) {
      return commit;
    }
  }
  return null;
}

/** 応答がないときや、サーバーのエラーのときに、やり直すまでの時間（ミリ秒） */
const RETRY_DELAYS = [1_000, 3_000, 10_000];

/**
 * reg-suit が公開した結果（out.json）が、その場所にあるかを返す。
 * ないとき、S3 は 404 ではなく 403 を返す（一覧を読む権限を公開していないため）。
 * 確かめられなかったときは、「ない」とみなして古いコミットと比べないよう、例外を投げる。
 */
export async function snapshotExists(
  url: string,
  retryDelays: readonly number[] = RETRY_DELAYS,
): Promise<boolean> {
  let reason: unknown;
  for (const delay of [0, ...retryDelays]) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      const { ok, status } = await fetch(url, { method: "HEAD" });
      if (ok) {
        return true;
      }
      if (status === 403 || status === 404) {
        return false;
      }
      reason = `HTTP ${status}`;
    } catch (error) {
      reason = error;
    }
  }
  throw new Error(`VRT の画像があるかを確かめられませんでした: ${url}`, {
    cause: reason,
  });
}

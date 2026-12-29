// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  baselineCandidates,
  findBaseline,
  snapshotExists,
} from "./vrtBaseline.mts";

describe("baselineCandidates", () => {
  let root: string;

  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: "pipe" });
  const head = () => git("rev-parse", "HEAD").trim();

  /** ファイルを 1 つ足してコミットし、そのハッシュを返す */
  const commit = (name: string) => {
    writeFileSync(path.join(root, name), name);
    git("add", name);
    git("commit", "--quiet", "-m", name);
    return head();
  };
  /** 今のブランチに取り込み、マージコミットのハッシュを返す */
  const merge = (branch: string) => {
    git("merge", "--quiet", "--no-ff", "-m", `merge ${branch}`, branch);
    return head();
  };
  const candidates = (base?: string) => [...baselineCandidates(git, base)];

  let first: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "vrt-baseline-"));
    git("init", "--quiet", "--initial-branch=main");
    git("config", "user.name", "test");
    git("config", "user.email", "test@example.com");
    git("config", "commit.gpgsign", "false");
    first = commit("first");
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("PR では、PR 自身のコミットを含めず、分岐点からさかのぼる", () => {
    const second = commit("second");
    git("switch", "--quiet", "-c", "feature");
    commit("feature-1");
    commit("feature-2");
    git("switch", "--quiet", "main");
    commit("after-branching");
    git("switch", "--quiet", "feature");

    expect(candidates("main")).toEqual([second, first]);
  });

  it("main を取り込んだ PR では、取り込んだ main のコミットからさかのぼる", () => {
    git("switch", "--quiet", "-c", "feature");
    commit("feature-1");
    git("switch", "--quiet", "main");
    const second = commit("second");
    git("switch", "--quiet", "feature");
    merge("main");

    expect(candidates("main")).toEqual([second, first]);
  });

  it("積み上げの上の PR では、下の PR のコミットを経て main までさかのぼる", () => {
    git("switch", "--quiet", "-c", "lower");
    const lower1 = commit("lower-1");
    const lower2 = commit("lower-2");
    git("switch", "--quiet", "-c", "upper");
    commit("upper-1");

    expect(candidates("lower")).toEqual([lower2, lower1, first]);
  });

  it("main への push では、今のコミットを含めず、ひとつ前からさかのぼる", () => {
    const second = commit("second");
    commit("third");

    expect(candidates()).toEqual([second, first]);
  });

  it("マージしても中身が変わらなければ、取り込んだブランチの先頭も候補にする", () => {
    git("switch", "--quiet", "-c", "lower");
    const lower = commit("lower");
    git("switch", "--quiet", "-c", "upper");
    const upper = commit("upper");
    git("switch", "--quiet", "main");
    const mergedLower = merge("lower");
    merge("upper");

    expect(candidates()).toEqual([upper, mergedLower, lower, first]);
  });

  it("ほかの変更が先に入っていて中身が違えば、ブランチの先頭は候補にしない", () => {
    git("switch", "--quiet", "-c", "feature");
    commit("feature");
    git("switch", "--quiet", "main");
    const second = commit("second");
    merge("feature");

    expect(candidates()).toEqual([second, first]);
  });
});

describe("findBaseline", () => {
  it("画像がある、いちばん近い候補を選び、その先は確かめない", async () => {
    const hasSnapshot = vi.fn(async (commit: string) => commit !== "a");

    expect(await findBaseline(["a", "b", "c"], hasSnapshot)).toBe("b");
    expect(hasSnapshot.mock.calls).toEqual([["a"], ["b"]]);
  });

  it("どの候補にも画像がなければ null を返す", async () => {
    expect(await findBaseline(["a", "b"], async () => false)).toBeNull();
  });
});

describe("snapshotExists", () => {
  const respond = (...results: (number | Error)[]) => {
    const fetchMock = vi.fn(async () => {
      const result = results.shift();
      if (typeof result !== "number") {
        throw result;
      }
      return new Response(null, { status: result });
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };

  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [200, true],
    [403, false],
    [404, false],
  ])("HTTP %i なら %s", async (status, expected) => {
    const fetchMock = respond(status);

    expect(await snapshotExists("https://example.com/out.json", [0])).toBe(
      expected,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("サーバーのエラーや通信の失敗は、やり直す", async () => {
    respond(503, new Error("network"), 200);

    expect(await snapshotExists("https://example.com/out.json", [0, 0])).toBe(
      true,
    );
  });

  it("やり直しても確かめられなければ、「ない」とせずに例外を投げる", async () => {
    respond(503, 503);

    await expect(
      snapshotExists("https://example.com/out.json", [0]),
    ).rejects.toThrow("確かめられませんでした");
  });
});

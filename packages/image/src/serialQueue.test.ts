import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SerialQueue } from "./serialQueue";

/** 外から終わらせられる処理 */
function deferred() {
  let finish = () => {};
  let fail = (_: Error) => {};
  const promise = new Promise<void>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  return { promise, finish, fail };
}

describe("SerialQueue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("前の処理が終わってから、頼まれた順に次を始める", async () => {
    const queue = new SerialQueue({ maxWaiting: 8, maxWaitMs: 1_000 });
    const events: string[] = [];
    const jobs = ["a", "b", "c"].map((name) => ({ name, ...deferred() }));
    const results = jobs.map((job) =>
      queue.run(async () => {
        events.push(`${job.name} 開始`);
        await job.promise;
        events.push(`${job.name} 終了`);
        return job.name;
      }),
    );

    await vi.advanceTimersByTimeAsync(0);
    expect(events).toEqual(["a 開始"]);
    for (const job of jobs) {
      job.finish();
    }
    await expect(Promise.all(results)).resolves.toEqual(["a", "b", "c"]);
    expect(events).toEqual([
      "a 開始",
      "a 終了",
      "b 開始",
      "b 終了",
      "c 開始",
      "c 終了",
    ]);
  });

  it("処理が失敗しても、次の処理を始める", async () => {
    const queue = new SerialQueue({ maxWaiting: 8, maxWaitMs: 1_000 });
    const first = deferred();
    const failed = queue.run(() => first.promise);
    const next = queue.run(async () => "次");
    first.fail(new Error("失敗"));
    await expect(failed).rejects.toThrow("失敗");
    await expect(next).resolves.toBe("次");
  });

  it("待っている数が上限に届いていたら、すぐに断る", async () => {
    const queue = new SerialQueue({ maxWaiting: 1, maxWaitMs: 1_000 });
    const first = deferred();
    const running = queue.run(() => first.promise);
    const waiting = queue.run(async () => "待っていた");
    await expect(queue.run(async () => {})).rejects.toMatchObject({
      status: 503,
      code: "busy",
    });
    first.finish();
    await running;
    await expect(waiting).resolves.toBe("待っていた");
  });

  it("待つ時間の上限を過ぎたら断り、順番を飛ばす", async () => {
    const queue = new SerialQueue({ maxWaiting: 8, maxWaitMs: 1_000 });
    const first = deferred();
    const running = queue.run(() => first.promise);
    const task = vi.fn(async () => {});
    const expired = expect(queue.run(task)).rejects.toMatchObject({
      code: "busy",
    });
    await vi.advanceTimersByTimeAsync(1_000);
    await expired;

    const next = queue.run(async () => "次");
    first.finish();
    await running;
    await expect(next).resolves.toBe("次");
    expect(task).not.toHaveBeenCalled();
  });
});

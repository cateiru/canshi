import { describe, expect, it, vi } from "vitest";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import {
  addFeedingSchedule,
  saveFeedingScheduleNotify,
} from "./saveFeedingSchedule";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    data.append(name, value);
  }
  return data;
}

describe("ごはんの時間の保存", () => {
  it("チェックを外した設定は false で送り、追加した時刻を知らせる", async () => {
    const add = vi.fn(async () => {});

    const state = await addFeedingSchedule(
      form({ time: "07:15", remindIfNotRecorded: "on" }),
      add,
    );

    expect(add).toHaveBeenCalledExactlyOnceWith({
      time: "07:15",
      notifyAtTime: false,
      remindIfNotRecorded: true,
    });
    expect(state).toEqual({ message: "07:15を追加しました" });
  });

  it("時刻のエラーは、送る前のものは時刻の欄に、サーバーが断ったものはフォームの上に出す", async () => {
    const add = vi.fn(() =>
      Promise.reject(
        new GraphqlRequestError("断った", "BAD_USER_INPUT", {
          time: ["07:15はすでに追加されています"],
        }),
      ),
    );

    expect(await addFeedingSchedule(form({ time: "07:10" }), add)).toEqual({
      fieldErrors: { time: ["時刻は15分刻みの時刻を選択してください"] },
    });
    expect(add).not.toHaveBeenCalled();
    expect(await addFeedingSchedule(form({ time: "07:15" }), add)).toEqual({
      formError: "07:15はすでに追加されています",
    });
  });

  it("通知の設定だけを保存する", async () => {
    const save = vi.fn(async () => {});

    expect(
      await saveFeedingScheduleNotify(form({ notifyAtTime: "on" }), save),
    ).toEqual({ message: "お知らせの設定を保存しました" });
    expect(save).toHaveBeenCalledExactlyOnceWith({
      notifyAtTime: true,
      remindIfNotRecorded: false,
    });
  });
});

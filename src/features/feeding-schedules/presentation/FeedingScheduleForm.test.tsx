import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addToast } from "@/components/ui";
import { FeedingScheduleForm } from "./FeedingScheduleForm";
import type { FeedingScheduleFormState } from "./saveFeedingSchedule";

vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast: vi.fn(),
}));

const schedule = {
  time: "07:00",
  notifyAtTime: false,
  remindIfNotRecorded: true,
};

describe("FeedingScheduleForm", () => {
  afterEach(() => {
    vi.mocked(addToast).mockClear();
  });

  it("保存できたら、ボタンの下ではなくトーストで知らせる", async () => {
    const action = vi.fn(
      async (
        _state: FeedingScheduleFormState,
        _formData: FormData,
      ): Promise<FeedingScheduleFormState> => ({
        message: "お知らせの設定を保存しました",
      }),
    );
    render(<FeedingScheduleForm action={action} schedule={schedule} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "保存する" }));
    });

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "お知らせの設定を保存しました",
        color: "success",
      }),
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(
      screen.queryByText("お知らせの設定を保存しました"),
    ).not.toBeInTheDocument();
  });

  it("保存できなかったときは、トーストを出さずにフォームの上にエラーを表示する", async () => {
    const action = vi.fn(
      async (
        _state: FeedingScheduleFormState,
        _formData: FormData,
      ): Promise<FeedingScheduleFormState> => ({
        formError: "この家のメンバーではないため変更できませんでした",
      }),
    );
    render(<FeedingScheduleForm action={action} schedule={schedule} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "保存する" }));
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "この家のメンバーではないため変更できませんでした",
    );
    expect(addToast).not.toHaveBeenCalled();
  });

  // `<form action>` で送ると、React がフォームを reset し、チェックがマウント時の値に戻る（Issue #527 と同じ）
  it("保存した後も、選んだチェックの状態のまま表示する", async () => {
    const action = vi.fn(
      async (
        _state: FeedingScheduleFormState,
        _formData: FormData,
      ): Promise<FeedingScheduleFormState> => ({
        message: "お知らせの設定を保存しました",
      }),
    );
    render(<FeedingScheduleForm action={action} schedule={schedule} />);
    const notifyAtTime = screen.getByRole("checkbox", {
      name: "時間になったら通知する",
    });
    expect(notifyAtTime).not.toBeChecked();

    fireEvent.click(notifyAtTime);
    expect(notifyAtTime).toBeChecked();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "保存する" }));
    });
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(action.mock.calls[0]?.[1].get("notifyAtTime")).toBe("on");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "保存する" })).toBeEnabled(),
    );
    expect(notifyAtTime).toBeChecked();
  });

  it("追加できたら入力を初期の値に戻し、追加できなかったら入力を残す", async () => {
    let result: FeedingScheduleFormState = { formError: "追加できません" };
    const action = vi.fn(
      async (_state: FeedingScheduleFormState, _formData: FormData) => result,
    );
    const { container } = render(<FeedingScheduleForm action={action} />);
    const notifyAtTime = screen.getByRole("checkbox", {
      name: "時間になったら通知する",
    });
    const time = () =>
      container.querySelector('select[name="time"]') as Element;
    const add = async () => {
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "追加する" }));
      });
    };
    fireEvent.change(time(), {
      target: { value: "03:45" },
    });
    fireEvent.click(notifyAtTime);

    await add();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "追加できません",
    );
    expect(time()).toHaveValue("03:45");
    expect(notifyAtTime).not.toBeChecked();

    result = { message: "03:45を追加しました" };
    await add();
    await waitFor(() => expect(time()).toHaveValue("07:00"));
    expect(notifyAtTime).toBeChecked();
    expect(action.mock.lastCall?.[1].get("time")).toBe("03:45");
  });

  it("触っていない設定は、読み直して変わった値を表示する", () => {
    const action = vi.fn(async (): Promise<FeedingScheduleFormState> => ({}));
    const { rerender } = render(
      <FeedingScheduleForm action={action} schedule={schedule} />,
    );
    const checkbox = (name: string) => screen.getByRole("checkbox", { name });
    fireEvent.click(checkbox("時間になったら通知する"));

    rerender(
      <FeedingScheduleForm
        action={action}
        schedule={{ ...schedule, remindIfNotRecorded: false }}
      />,
    );

    expect(checkbox("記録がないときに確認の通知をする")).not.toBeChecked();
    expect(checkbox("時間になったら通知する")).toBeChecked();
  });
});

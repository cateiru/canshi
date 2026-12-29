import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { ApiTokenPermissionForm } from "./ApiTokenPermissionForm";

const write = () => screen.getByRole("checkbox", { name: "書く" });

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "保存する" }));
  });
}

describe("ApiTokenPermissionForm", () => {
  it("今の権限から始め、変えた権限を保存する。保存した後も、選んだまま残す", async () => {
    const save = vi.fn(async (_canWrite: boolean) => undefined);
    render(<ApiTokenPermissionForm canWrite save={save} />);
    expect(write()).toBeChecked();

    fireEvent.click(write());
    await submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith(false));
    expect(write()).not.toBeChecked();

    fireEvent.click(write());
    await submit();
    await waitFor(() => expect(save).toHaveBeenLastCalledWith(true));
  });

  it("保存できなければ、理由を表示する", async () => {
    render(
      <ApiTokenPermissionForm
        canWrite={false}
        save={async () => {
          throw new GraphqlRequestError(
            "トークンが見つかりません",
            "NOT_FOUND",
          );
        }}
      />,
    );
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "トークンが見つかりません",
    );
  });
});

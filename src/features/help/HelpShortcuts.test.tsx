import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { ViewerProvider } from "@/presentation/auth/ViewerProvider";
import { GraphqlProvider } from "@/presentation/graphql/client/GraphqlProvider";
import { HelpShortcuts } from "./HelpShortcuts";

const goToLogin = vi.hoisted(() => vi.fn());
vi.mock("@/presentation/graphql/client/login", async (original) => ({
  ...(await original<object>()),
  goToLogin,
}));

const fetchMock = vi.fn<typeof fetch>();

/** ログイン中のユーザーは読めて、その後の導線のクエリに `shortcuts` を返す */
function renderShortcuts(shortcuts: object) {
  fetchMock.mockImplementation(async (_url, init) =>
    Response.json(
      String(init?.body).includes("HelpShortcuts")
        ? shortcuts
        : {
            data: {
              viewer: {
                __typename: "Viewer",
                id: "user-1",
                unreadNotificationCount: 0,
              },
            },
          },
    ),
  );
  return renderWithRouter(
    <GraphqlProvider>
      <ViewerProvider>
        <HelpShortcuts target="cat-detail" />
      </ViewerProvider>
    </GraphqlProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});

describe("HelpShortcuts", () => {
  it("記事を開いているあいだにログインが切れたら、ログイン画面へ移さず、何も出さない", async () => {
    const { container } = renderShortcuts({
      data: null,
      errors: [
        {
          message: "ログインしてください",
          extensions: { code: "UNAUTHENTICATED" },
        },
      ],
    });

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(goToLogin).not.toHaveBeenCalled();
  });
});

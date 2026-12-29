import { render } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useViewer } from "@/presentation/auth/ViewerProvider";
import { usePathname } from "@/presentation/navigation/router";
import { CookieRenewal } from "./CookieRenewal";
import { renewCookies } from "./renewCookies";

vi.mock("@/presentation/auth/ViewerProvider", () => ({
  useViewer: vi.fn(),
}));
vi.mock("@/presentation/navigation/router", () => ({ usePathname: vi.fn() }));
vi.mock("./renewCookies", () => ({ renewCookies: vi.fn() }));

const viewer = { id: "user-1" } as ReturnType<typeof useViewer>["viewer"];

beforeEach(() => {
  vi.mocked(renewCookies).mockReset().mockResolvedValue(false);
});

it.each([
  { name: "ログインしている", viewer, pathname: "/cats", expected: 1 },
  {
    name: "ログインしていなくても使える見た目設定",
    viewer: null,
    pathname: "/settings/appearance",
    expected: 1,
  },
  {
    name: "ログインせずにヘルプを見ている",
    viewer: null,
    pathname: "/help",
    expected: 0,
  },
])("$name ときに付け直すか：$expected 回", ({ viewer, pathname, expected }) => {
  vi.mocked(useViewer).mockReturnValue({ viewer, isLoading: false });
  vi.mocked(usePathname).mockReturnValue(pathname);

  render(<CookieRenewal />);

  expect(renewCookies).toHaveBeenCalledTimes(expected);
});

import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { PageTransition } from "./PageTransition";
import { PAGE_CROSSFADE_CLASS } from "./pageCrossfade";

const { usePathname, updates } = vi.hoisted(() => ({
  usePathname: vi.fn(),
  updates: [] as string[],
}));
vi.mock("next/navigation", () => ({ usePathname }));
// テストで使う React には ViewTransition がない（Next.js に入っている React だけが持つ）
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  ViewTransition: ({
    update,
    children,
  }: {
    update: string;
    children: ReactNode;
  }) => {
    updates.push(update);
    return children;
  },
}));

it("別のページへ移るときだけクロスフェードし、移った後に指定を外す", () => {
  usePathname.mockReturnValue("/cats");
  const { rerender } = render(<PageTransition>一覧</PageTransition>);
  expect(updates).toEqual(["none"]);

  usePathname.mockReturnValue("/cats/tama");
  rerender(<PageTransition>たま</PageTransition>);
  expect(updates).toEqual(["none", PAGE_CROSSFADE_CLASS, "none"]);
});

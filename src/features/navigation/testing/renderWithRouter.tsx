import { type RenderOptions, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";

/**
 * リンクを含む部品や、URL を読む部品を、ルーターの中で描く。
 * @param url 開いているページの URL（パスとクエリ）
 */
export function renderWithRouter(
  ui: ReactNode,
  {
    url = "/",
    ...options
  }: Omit<RenderOptions, "wrapper"> & { url?: string } = {},
) {
  return render(ui, {
    ...options,
    wrapper: ({ children }) => (
      <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
    ),
  });
}

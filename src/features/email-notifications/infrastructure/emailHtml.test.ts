// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderEmailHtml } from "./emailHtml";

const renderNotificationEmail = vi.hoisted(() => vi.fn());

vi.mock("@canshi/email", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@canshi/email")>();
  renderNotificationEmail.mockImplementation(actual.renderNotificationEmail);
  return { ...actual, renderNotificationEmail };
});

const LINKS = {
  appUrl: "https://canshi.example",
  unsubscribeUrl: "https://canshi.example/unsubscribe/header.payload.signature",
};

const consoleError = vi.spyOn(console, "error");

beforeEach(() => {
  consoleError.mockReset();
});

describe("renderEmailHtml", () => {
  it("お知らせのメールの HTML を作る", () => {
    const html = renderEmailHtml({
      template: "notification",
      notifications: [
        {
          title: "たまの3歳の誕生日",
          body: "たまが3歳になりました",
          url: "https://canshi.example/cats/cat-1",
        },
      ],
      ...LINKS,
    });

    expect(html).toContain("たまの3歳の誕生日");
    expect(html).toContain('href="https://canshi.example/cats/cat-1"');
    expect(html).toContain(`href="${LINKS.unsubscribeUrl}"`);
  });

  it("テストメールの HTML を作る", () => {
    const html = renderEmailHtml({ template: "test", ...LINKS });

    expect(html).toContain("テストメール");
    expect(html).toContain(`href="${LINKS.unsubscribeUrl}"`);
  });

  it("HTML を作れなかったときは、エラーを残して null を返す（テキストだけで送る）", () => {
    renderNotificationEmail.mockImplementationOnce(() => {
      throw new Error("render failed");
    });

    expect(
      renderEmailHtml({
        template: "notification",
        notifications: [{ title: "見出し", body: "本文", url: LINKS.appUrl }],
        ...LINKS,
      }),
    ).toBeNull();
    expect(consoleError).toHaveBeenCalled();
  });
});

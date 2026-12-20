import { describe, expect, it } from "vitest";
import { renderNotificationEmail } from "./NotificationEmail";

const LINKS = {
  appUrl: "https://canshi.example",
  unsubscribeUrl: "https://canshi.example/unsubscribe/header.payload.signature",
};

const birthday = {
  title: "たまの3歳の誕生日",
  body: "たまが3歳になりました",
  url: "https://canshi.example/cats/cat-1",
};
const shampoo = {
  title: "クロのシャンプーの時期です",
  body: "前回のシャンプーから3ヶ月が経過しました",
  url: "https://canshi.example/cats/cat-2/shampoo-records",
};

describe("renderNotificationEmail", () => {
  it("お知らせの見出し・本文と、開くボタンのリンクを載せる", () => {
    const html = renderNotificationEmail({
      notifications: [birthday],
      ...LINKS,
    });

    expect(html).toMatch(/^<!DOCTYPE html PUBLIC/);
    expect(html).toContain('<html dir="ltr" lang="ja">');
    expect(html).toContain("新しいお知らせがあります");
    expect(html).toContain("たまの3歳の誕生日");
    expect(html).toContain("たまが3歳になりました");
    expect(html).toContain('href="https://canshi.example/cats/cat-1"');
    expect(html).toContain("CANSHI で開く");
  });

  it("複数なら、件数を見出しに入れ、渡した順に並べる", () => {
    const html = renderNotificationEmail({
      notifications: [birthday, shampoo, { ...shampoo, title: "3 件目" }],
      ...LINKS,
    });

    expect(html).toContain("新しいお知らせが3件あります");
    expect(html.indexOf(birthday.title)).toBeLessThan(
      html.indexOf(shampoo.title),
    );
    expect(html.indexOf(shampoo.title)).toBeLessThan(html.indexOf("3 件目"));
  });

  it("ログインしなくてもメールを止められるよう、配信停止のページへのリンクを載せる", () => {
    const html = renderNotificationEmail({
      notifications: [birthday],
      ...LINKS,
    });

    expect(html).toContain(
      'href="https://canshi.example/unsubscribe/header.payload.signature"',
    );
    expect(html).toContain("配信停止のページ");
  });

  it("ロゴはアプリのオリジンから読み込み、画像の先読みのタグは付けない", () => {
    const html = renderNotificationEmail({
      notifications: [birthday],
      ...LINKS,
    });

    expect(html).toContain('src="https://canshi.example/icons/icon-192.png"');
    expect(html).not.toContain('rel="preload"');
  });

  it("本文の改行は <br> にする", () => {
    const html = renderNotificationEmail({
      notifications: [{ ...birthday, body: "1 行目\n2 行目\r\n3 行目" }],
      ...LINKS,
    });

    expect(html).toContain("1 行目<br/>2 行目<br/>3 行目");
  });

  it("ねこの名前などに含まれる HTML は、文字として表示する", () => {
    const html = renderNotificationEmail({
      notifications: [
        {
          ...birthday,
          title: '<script>alert("x")</script>',
          body: '<img src="x" onerror="alert(1)">',
        },
      ],
      ...LINKS,
    });

    expect(html).not.toContain("<script>");
    expect(html).not.toContain('<img src="x"');
    expect(html).toContain("&lt;script&gt;");
  });

  it("受信したメールの一覧には、1 件目の本文を 1 行にして出す", () => {
    const html = renderNotificationEmail({
      notifications: [
        { ...birthday, body: "たまが\n3歳になりました" },
        shampoo,
      ],
      ...LINKS,
    });

    expect(html).toMatch(
      /<div style="display:none[^"]*"[^>]*>たまが 3歳になりました</,
    );
  });
});

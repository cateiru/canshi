// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildNotificationEmail, buildTestEmail } from "./emailMessage";

const LINKS = {
  origin: "https://canshi.example",
  unsubscribeToken: "header.payload.signature",
};

const birthday = {
  title: "たまの3歳の誕生日",
  body: "たまが3歳になりました",
  url: "/cats/cat-1",
};
const shampoo = {
  title: "クロのシャンプーの時期です",
  body: "前回のシャンプーから3ヶ月が経過しました",
  url: "/cats/cat-2/shampoo-records",
};

describe("buildNotificationEmail", () => {
  it("1 件なら、件名をお知らせの見出しにし、URL にオリジンを付ける", () => {
    const { subject, text, oneClickUnsubscribeUrl } = buildNotificationEmail(
      [birthday],
      LINKS,
    );

    expect(subject).toBe("たまの3歳の誕生日");
    expect(text).toContain(
      "■ たまの3歳の誕生日\nたまが3歳になりました\nhttps://canshi.example/cats/cat-1\n",
    );
    // ログインしなくてもメールを止められるよう、配信停止のページを必ず案内する
    expect(text).toContain(
      "\nhttps://canshi.example/unsubscribe/header.payload.signature\n",
    );
    expect(oneClickUnsubscribeUrl).toBe(
      "https://canshi.example/unsubscribe/header.payload.signature/one-click",
    );
  });

  it("複数なら 1 通にまとめ、件名にほかの件数を入れる", () => {
    const { subject, text } = buildNotificationEmail(
      [birthday, shampoo, { ...shampoo, title: "3 件目" }],
      LINKS,
    );

    expect(subject).toBe("たまの3歳の誕生日 ほか2件のお知らせ");
    expect(text.indexOf(birthday.title)).toBeLessThan(
      text.indexOf(shampoo.title),
    );
    expect(text).toContain("https://canshi.example/cats/cat-2/shampoo-records");
    expect(text).toContain("■ 3 件目");
  });

  it("見出しの改行は空白にして、件名を 1 行にする", () => {
    const { subject } = buildNotificationEmail(
      [{ ...birthday, title: "たま\r\nBcc: someone@example.com" }],
      LINKS,
    );

    expect(subject).toBe("たま Bcc: someone@example.com");
  });
});

describe("buildTestEmail", () => {
  it("メールを止められるよう、配信停止のページを案内する", () => {
    const { subject, text, oneClickUnsubscribeUrl } = buildTestEmail(LINKS);

    expect(subject).toBe("テストメール");
    expect(text).toContain(
      "\nhttps://canshi.example/unsubscribe/header.payload.signature\n",
    );
    expect(oneClickUnsubscribeUrl).toBe(
      "https://canshi.example/unsubscribe/header.payload.signature/one-click",
    );
  });
});

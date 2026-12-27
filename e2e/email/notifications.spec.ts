import {
  type EmailNotificationItem,
  renderNotificationEmail,
} from "@canshi/email";
import { takeSnapshot, test } from "../vrt-snapshot";
import { APP_URL, LINKS, openEmail, VIEWPORTS } from "./email";

const NOTIFICATIONS: [EmailNotificationItem, ...EmailNotificationItem[]] = [
  {
    title: "たまの3歳の誕生日",
    body: "たまが3歳になりました",
    url: `${APP_URL}/cats/cat-1`,
  },
  {
    title: "ごはんはあげましたか？",
    body: "08:00のごはんの記録がありません。あげていたら記録しておきましょう",
    url: `${APP_URL}/cats/cat-1/feeding-records`,
  },
  {
    title: "メンテナンスのお知らせ",
    body: "12月28日 2:00〜4:00 にメンテナンスを行います。\nこの間は、記録の追加・変更ができません。",
    url: `${APP_URL}/announcements/announcement-1`,
  },
];

for (const { name, viewport } of VIEWPORTS) {
  test.describe(name, () => {
    test.use({ viewport });

    test("お知らせが1件のメール", async ({ page }, testInfo) => {
      await openEmail(
        page,
        renderNotificationEmail({
          notifications: [NOTIFICATIONS[0]],
          ...LINKS,
        }),
      );
      await takeSnapshot(page, testInfo);
    });

    test("お知らせが複数件のメール", async ({ page }, testInfo) => {
      await openEmail(
        page,
        renderNotificationEmail({ notifications: NOTIFICATIONS, ...LINKS }),
      );
      await takeSnapshot(page, testInfo);
    });
  });
}

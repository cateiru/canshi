import type { Metadata } from "next";
import { TbChevronRight } from "react-icons/tb";
import { ButtonLink } from "@/components/ui";
import { HelpArticle } from "@/features/help/HelpArticle";
import styles from "@/features/help/HelpContent.module.css";
import { HelpSteps } from "@/features/help/HelpSteps";
import { getHelpTopic } from "@/features/help/topics";
import { MAX_AWAITING_INQUIRIES } from "@/features/inquiries/domain/inquiry";
import { INQUIRIES_PATH } from "@/features/inquiries/domain/inquiryNotification";
import { INQUIRY_MESSAGE_MAX_LENGTH } from "@/features/inquiries/domain/schema";
import { Surface } from "@/features/shared/Surface";

const SLUG = "contact";

export const metadata: Metadata = {
  title: getHelpTopic(SLUG).title,
};

export default function ContactHelpPage() {
  return (
    <HelpArticle
      slug={SLUG}
      lead={
        <>
          <p>
            使い方で困っていること、気づいた不具合、ほしい機能などは、設定の「お問い合わせ」から
            CANSHI に送れます。
          </p>
          <p>
            お問い合わせは、ログインしているあなたのアカウントから送ります。メールアドレスなどの入力はいりません。返信は通知でお知らせします。
          </p>
        </>
      }
      related={["notifications"]}
    >
      <Surface title="お問い合わせを送る" gap="md">
        <HelpSteps
          steps={[
            {
              title: "設定の「お問い合わせ」を開きます",
              action: (
                <ButtonLink href={INQUIRIES_PATH} rightIcon={TbChevronRight}>
                  お問い合わせを開く
                </ButtonLink>
              ),
            },
            {
              title: "「お問い合わせ内容」に書いて「送信する」を押します",
              body: (
                <p>
                  1 回に {INQUIRY_MESSAGE_MAX_LENGTH}
                  文字まで送れます。送ったお問い合わせは、同じページの「これまでのお問い合わせ」から見返せます。
                </p>
              ),
              screenshot: {
                name: "contact-new",
                alt: "お問い合わせの画面。「お問い合わせ内容」の入力欄と「送信する」ボタンが並んでいる",
              },
            },
          ]}
        />
        <ul className={styles.points}>
          <li>
            返信を待っているお問い合わせが {MAX_AWAITING_INQUIRIES}
            件あるときは、新しく送れません。返信が届いてから送るか、待っているお問い合わせに続きを書き足してください。
          </li>
        </ul>
      </Surface>

      <Surface title="返信を受け取る" gap="md">
        <HelpSteps
          steps={[
            {
              title: "返信が届くと、通知でお知らせします",
              body: (
                <p>
                  画面右上のベルのアイコンから確認できます。端末の通知をオンにしていれば、スマートフォンやパソコンにも届きます。
                </p>
              ),
            },
            {
              title: "「返信する」で続きを送れます",
              body: (
                <p>
                  通知の「返信する」を押すと、そのお問い合わせのやりとりが開きます。「続きを送る」に書いて送ると、通知は完了になります。続きを送らないときは、「完了にする」で通知を閉じてください。
                </p>
              ),
              screenshot: {
                name: "inquiry-conversation",
                alt: "お問い合わせのやりとりの画面。送ったお問い合わせと CANSHI からの返信が並び、その下に「続きを送る」の入力欄がある",
              },
            },
          ]}
        />
      </Surface>
    </HelpArticle>
  );
}

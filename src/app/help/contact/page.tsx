import { TbChevronRight } from "react-icons/tb";
import { ButtonLink } from "@/components/ui";
import { MAX_AWAITING_INQUIRIES } from "@/domain/entity/inquiry";
import { INQUIRIES_PATH } from "@/domain/inquiries/inquiryNotification";
import { INQUIRY_MESSAGE_MAX_LENGTH } from "@/domain/inquiries/schema";
import { HelpArticle } from "@/presentation/help/HelpArticle";
import styles from "@/presentation/help/HelpContent.module.css";
import { HelpSteps } from "@/presentation/help/HelpSteps";
import { getHelpTopic, helpHref } from "@/presentation/help/topics";
import { CONTACT_EMAIL, TERMS_PATH } from "@/presentation/legal/constants";
import { Link } from "@/presentation/navigation/Link";
import { pageMeta } from "@/presentation/shared/pageMeta";
import { Surface } from "@/presentation/shared/Surface";

const SLUG = "contact";

export const meta = pageMeta({
  title: getHelpTopic(SLUG).title,
  canonical: true,
});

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
            共通のごはん商品にない商品の追加も、お問い合わせでリクエストできます。共通のごはん商品を検索して見つからないときに「お問い合わせからリクエストする」を押すと、検索した条件が入った状態でお問い合わせの画面が開きます（
            <Link
              href={helpHref("household-food")}
              className={styles.inlineLink}
            >
              家のごはんの設定方法
            </Link>
            ）。
          </li>
          <li>
            返信を待っているお問い合わせが {MAX_AWAITING_INQUIRIES}
            件あるときは、新しく送れません。返信が届いてから送るか、待っているお問い合わせに続きを書き足してください。
          </li>
          <li>
            ログインできないときは、メール（
            <a href={`mailto:${CONTACT_EMAIL}`} className={styles.inlineLink}>
              {CONTACT_EMAIL}
            </a>
            ）でお問い合わせください。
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

      <Surface title="お問い合わせを終える" gap="md">
        <HelpSteps
          steps={[
            {
              title:
                "お問い合わせのやりとりの画面で「解決済みにする」か「クローズする」を押します",
              body: (
                <p>
                  困りごとが解決したら「解決済みにする」、解決していなくてもやりとりを終えたいとき（必要がなくなったときなど）は「クローズする」を押します。
                </p>
              ),
              screenshot: {
                name: "inquiry-close",
                alt: "お問い合わせのやりとりの画面。「お問い合わせを終える」に「解決済みにする」と「クローズする」のボタンが並んでいる",
              },
            },
            {
              title: "確認のメッセージで、もう一度押します",
              body: (
                <p>
                  終えたお問い合わせは、一覧に「解決済み」「クローズ」と表示されます。まだ完了にしていない返信の通知は、完了になります。
                </p>
              ),
            },
          ]}
        />
        <ul className={styles.points}>
          <li>
            終えたお問い合わせには、続きを送れません。元にも戻せません。別のご用件や、同じことでまた困ったときは、新しくお問い合わせしてください。
          </li>
          <li>
            終えたお問い合わせは、返信を待っているお問い合わせ（
            {MAX_AWAITING_INQUIRIES}件まで）に数えません。
          </li>
          <li>
            対応が終わったお問い合わせは、CANSHI
            が解決済み・クローズにすることもあります。そのときは、やりとりの最後に「CANSHI
            が解決済みにしました」のように表示します。
          </li>
        </ul>
      </Surface>

      <Surface title="退会したいとき" gap="md">
        <p>
          退会（アカウントの削除）は、お問い合わせで受け付けています（
          <Link href={TERMS_PATH} className={styles.inlineLink}>
            利用規約
          </Link>
          の「アカウント」）。申し出る前に、次のことを済ませてください。
        </p>
        <HelpSteps
          steps={[
            {
              title: "残したい記録を保存します",
              body: (
                <p>
                  退会すると記録を見られなくなります。残したい記録は、
                  <Link
                    href={helpHref("record-exports")}
                    className={styles.inlineLink}
                  >
                    記録の出力
                  </Link>
                  で保存しておいてください。
                </p>
              ),
            },
            {
              title: "家を削除するか、家から抜けます",
              body: (
                <ul className={styles.points}>
                  <li>
                    オーナーになっている家は、その家のねこをすべて削除してから、家の設定で家を削除します。家族に記録を残したいときは、家の設定の「メンバー」でオーナーを交代してから、家から抜けます。
                  </li>
                  <li>
                    メンバーとして参加している家は、家の設定の「メンバー」から家を抜けます。
                  </li>
                </ul>
              ),
            },
            {
              title: "お問い合わせで退会を申し出ます",
              body: (
                <p>
                  「お問い合わせ内容」に退会したいことを書いて送ってください。内容を確かめてから、退会の手続きをします。
                </p>
              ),
            },
          ]}
        />
      </Surface>
    </HelpArticle>
  );
}

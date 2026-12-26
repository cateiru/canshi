import type { Metadata } from "next";
import Link from "next/link";
import { HelpArticle } from "@/features/help/HelpArticle";
import styles from "@/features/help/HelpContent.module.css";
import { HelpShortcuts } from "@/features/help/HelpShortcuts";
import { HelpSteps } from "@/features/help/HelpSteps";
import { getHelpTopic, helpHref } from "@/features/help/topics";
import { INQUIRIES_PATH } from "@/features/inquiries/domain/inquiryNotification";
import { Surface } from "@/features/shared/Surface";

const SLUG = "delete-account";

export const metadata: Metadata = {
  title: getHelpTopic(SLUG).title,
};

export default function DeleteAccountHelpPage() {
  return (
    <HelpArticle
      slug={SLUG}
      lead={
        <p>
          退会するときは、アカウント設定からアカウントを削除します。削除すると、ログインできなくなり、元に戻せません。先にねこや家を削除する必要はありません。
        </p>
      }
      related={["record-exports", "create-household", "contact"]}
    >
      <Surface title="入っている家がどうなるか" gap="md">
        <ul className={styles.points}>
          <li>
            あなただけの家は、ねこ・記録・写真ごと、アカウントと一緒に削除されます。残したいときは、先に家族を招待してください。
          </li>
          <li>
            あなたがオーナーで、ほかのメンバーがいる家は、あなたが選んだ人がオーナーを引き継ぎ、ねこと記録ごと残ります。
          </li>
          <li>メンバーとして入っている家からは、自動で抜けます。</li>
          <li>
            残る家にあなたがつけた記録・写真と、記録した人としてのあなたの名前は、ほかのメンバーが引き続き見られます。
          </li>
        </ul>
      </Surface>

      <Surface title="アカウントを削除する" gap="md">
        <HelpSteps
          steps={[
            {
              title: "残しておきたい記録があれば、先に出力します",
              body: (
                <p>
                  くわしくは
                  <Link
                    href={helpHref("record-exports")}
                    className={styles.inlineLink}
                  >
                    記録の出力（CSV）
                  </Link>
                  をご覧ください。
                </p>
              ),
              action: <HelpShortcuts target="record-exports" />,
            },
            {
              title:
                "設定の「アカウント設定」を開き、「アカウントを削除」を押します",
              action: <HelpShortcuts target="delete-account" />,
            },
            {
              title: "入っている家がどうなるかを確かめます",
              body: (
                <p>
                  ほかのメンバーがいる家のオーナーのときは、「次のオーナー」で引き継ぐ人を選びます。
                </p>
              ),
              screenshot: {
                name: "delete-account",
                alt: "アカウントを削除する画面。一緒に削除される家と、記録の出力へのリンク、「アカウントを削除」ボタンがある",
              },
            },
            {
              title:
                "「アカウントを削除」を押し、確認のメッセージで「削除する」を押します",
              body: (
                <p>
                  ログイン中のすべての端末からログアウトします。AI との接続・API
                  トークン・カレンダー連携も使えなくなります。
                </p>
              ),
            },
          ]}
        />
        <ul className={styles.points}>
          <li>
            同じメールアドレスでもう一度ログインすると、新しいアカウントになります。前のアカウントの記録は戻りません。
          </li>
          <li>
            うまく削除できないときは、
            <Link href={INQUIRIES_PATH} className={styles.inlineLink}>
              お問い合わせ
            </Link>
            からお知らせください。
          </li>
        </ul>
      </Surface>
    </HelpArticle>
  );
}

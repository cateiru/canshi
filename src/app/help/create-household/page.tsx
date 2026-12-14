import type { Metadata } from "next";
import { HelpArticle } from "@/features/help/HelpArticle";
import styles from "@/features/help/HelpContent.module.css";
import { HelpShortcuts } from "@/features/help/HelpShortcuts";
import { HelpSteps } from "@/features/help/HelpSteps";
import { getHelpTopic } from "@/features/help/topics";
import { HOUSEHOLD_INVITATION_MAX_AGE_SECONDS } from "@/features/households/domain/household";
import { Surface } from "@/features/shared/Surface";

const SLUG = "create-household";

export const metadata: Metadata = {
  title: getHelpTopic(SLUG).title,
};

const invitationMaxAgeDays =
  HOUSEHOLD_INVITATION_MAX_AGE_SECONDS / (24 * 60 * 60);

export default function CreateHouseholdHelpPage() {
  return (
    <HelpArticle
      slug={SLUG}
      lead={
        <p>
          ねこを登録するには、先に「家」が必要です。家を作ると、あなたがその家のオーナーになります。いっしょにお世話をする家族は、招待
          URL で家に招待できます。
        </p>
      }
      related={["households-and-cats", "add-cat", "household-food"]}
    >
      <Surface title="家を作成する" gap="md">
        <HelpSteps
          steps={[
            {
              title: "ねこ一覧の「家を作成する」を押します",
              action: <HelpShortcuts target="household-new" />,
              body: (
                <p>
                  まだ家がないときは、ねこ一覧に家の作成の案内が表示されます。家を持っているときは、ねこ一覧の「追加する」や、設定の「家の設定」からも作成できます。
                </p>
              ),
              screenshot: {
                name: "cats-empty",
                alt: "家がないときのねこ一覧。「家を作成する」ボタンが表示されている",
              },
            },
            {
              title: "家の名前を入力して「家を作成する」を押します",
              body: (
                <p>
                  「わが家」など、家族でわかる名前を付けてください。名前はあとから家の設定で変えられます。
                </p>
              ),
              screenshot: {
                name: "household-new",
                alt: "家を作成する画面。家の名前の入力欄と「家を作成する」ボタンがある",
              },
            },
          ]}
        />
      </Surface>

      <Surface title="家族を招待する" gap="md">
        <p>家族の招待は、家のオーナーが行います。</p>
        <HelpSteps
          steps={[
            {
              title: "設定の「家の設定」から、招待したい家を開きます",
              action: <HelpShortcuts target="household-invitation" />,
              body: (
                <p>
                  家の設定では、家の名前・メンバー・ごはんの設定・招待を管理できます。
                </p>
              ),
              screenshot: {
                name: "household-detail",
                alt: "家の設定の画面。家の名前・メンバー・ごはんの設定が並んでいる",
              },
            },
            {
              title: "「招待」の「招待 URL を発行する」を押します",
              body: (
                <>
                  <p>
                    表示された URL
                    を「コピーする」や「共有する」で家族に送ります。この画面を閉じると
                    URL は表示し直せないため、送ってから閉じてください。
                  </p>
                  <p>
                    1 つの URL で参加できるのは 1 人だけで、発行から
                    {invitationMaxAgeDays}
                    日で使えなくなります。複数の家族を招待するときは、人数分の
                    URL を発行してください。
                  </p>
                </>
              ),
              screenshot: {
                name: "household-invitation",
                alt: "招待 URL のダイアログ。URL と「コピーする」「共有する」ボタンが表示されている",
              },
            },
            {
              title: "招待された家族が URL を開きます",
              body: (
                <p>
                  ログインしていないときは、ログインしてから招待の画面に戻ります。はじめてアカウントを作成したときは、「アカウントを作成いただきありがとうございます！」と表示されるので、右上の
                  ✕ で閉じてください。
                </p>
              ),
              screenshot: {
                name: "welcome-invited",
                alt: "招待の画面の上に「アカウントを作成いただきありがとうございます！」と表示され、右上に閉じるボタンがある",
              },
            },
            {
              title: "招待の画面で「参加する」を押します",
              body: (
                <>
                  <p>
                    招待の画面には、誰からどの家に招待されているかが表示されます。参加すると、その家のねこの記録を見たり書いたりできるようになります。
                  </p>
                  <p>
                    参加しないときは「キャンセル」を押します。招待 URL
                    は使われずに残るため、あとから開き直して参加することもできます。
                  </p>
                </>
              ),
              screenshot: {
                name: "household-join",
                alt: "招待の画面。自分と家が線でつながった図と、招待した人からの招待の案内、「参加する」「キャンセル」ボタンが表示されている",
              },
            },
          ]}
        />
      </Surface>

      <Surface title="アカウントを作成したときに招待 URL を開く" gap="md">
        <p>
          はじめてアカウントを作成すると、「招待URLはお持ちですか？」と聞く画面が表示されます。家族から招待
          URL が届いているときは、この画面から招待の画面を開けます。招待 URL
          を開いてからアカウントを作成したときは、この画面は表示されず、招待の画面が開きます。
        </p>
        <HelpSteps
          steps={[
            {
              title: "「もっている」を押します",
              body: (
                <p>
                  招待 URL
                  を持っていないときは「もっていない」を押すと、家の作成からご案内する「はじめてガイド」がはじまります。
                </p>
              ),
              screenshot: {
                name: "welcome-modal",
                alt: "アカウントを作成したときの画面。「招待URLはお持ちですか？」と表示され、「もっている」「もっていない」のボタンが並んでいる",
              },
            },
            {
              title: "招待 URL を貼り付けて「適用」を押します",
              body: (
                <p>
                  招待の画面が開きます。「参加する」を押すと、その家に参加できます。
                </p>
              ),
              screenshot: {
                name: "welcome-invitation",
                alt: "招待 URL を入力する画面。招待 URL の入力欄と「適用」ボタンがある",
              },
            },
          ]}
        />
      </Surface>

      <Surface title="困ったときは" gap="md">
        <ul className={styles.points}>
          <li>
            URL
            がわからなくなったときや、送り先を間違えたときは、家の設定の「まだ使われていない招待」から招待を無効化して、発行し直してください。
          </li>
          <li>
            メンバーを家から外す・オーナーを交代するのは、家の設定の「メンバー」から行えます（オーナーのみ）。
          </li>
          <li>
            家を削除するには、先にその家のねこをすべて削除する必要があります。
          </li>
        </ul>
      </Surface>
    </HelpArticle>
  );
}

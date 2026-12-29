import { HelpArticle } from "@/presentation/help/HelpArticle";
import styles from "@/presentation/help/HelpContent.module.css";
import { HelpShortcuts } from "@/presentation/help/HelpShortcuts";
import { HelpSteps } from "@/presentation/help/HelpSteps";
import { getHelpTopic, helpHref } from "@/presentation/help/topics";
import { Link } from "@/presentation/navigation/Link";
import { pageMeta } from "@/presentation/shared/pageMeta";
import { Surface } from "@/presentation/shared/Surface";

const SLUG = "household-food";

export const meta = pageMeta({
  title: getHelpTopic(SLUG).title,
  canonical: true,
});

export default function HouseholdFoodHelpPage() {
  return (
    <HelpArticle
      slug={SLUG}
      lead={
        <>
          <p>
            ごはんの記録に使う商品や、ごはんの時間は、家ごとに登録して家のメンバー全員で使います。設定の「家の設定」から家を選び、「ごはん」の項目から登録します。
          </p>
          <p>
            ごはんを記録するには、少なくとも1つのごはん商品が必要です。まずはいつもあげているごはんを登録しましょう。
          </p>
        </>
      }
      related={[
        "feeding-presets",
        "feeding-modes",
        "records/feeding-records",
        "notifications",
      ]}
    >
      <Surface title="ごはん商品を登録する" gap="md">
        <HelpSteps
          steps={[
            {
              title:
                "家の設定の「ごはん商品一覧」を開き、「商品を登録する」を押します",
              action: <HelpShortcuts target="food-products" />,
              body: (
                <p>
                  登録の方法を「共通のごはん商品から探す」か「手動で入力する」から選びます。
                </p>
              ),
              screenshot: {
                name: "food-product-add",
                alt: "ごはん商品の登録方法を選ぶ画面。「共通のごはん商品から探す」と「手動で入力する」が並んでいる",
              },
            },
            {
              title: "商品を選ぶか、商品の情報を入力して登録します",
              body: (
                <>
                  <p>
                    「共通のごはん商品から探す」では、商品名やメーカー名で検索し、画像付きの候補から選ぶだけで登録できます。
                  </p>
                  <p>
                    見つからないときは「手動で入力する」で、商品名・カロリー（100gあたり）・内容量などを入力します。カロリーは、ごはんを記録したときに食べたカロリーの計算に使います。
                  </p>
                  <p>
                    探している商品が見つからないときは、条件を指定して検索した結果の最後にある「お問い合わせからリクエストする」から、共通のごはん商品への追加をリクエストできます。検索した条件が入ったお問い合わせの画面が開くので、商品名やメーカー名がわかるときは書き足して、「送信する」を押してください。追加したら、お問い合わせへの返信でお知らせします。
                  </p>
                  <p>
                    スープやミルクなど量を ml で量る商品は、「量の単位」で ml
                    を選びます。カロリーは 100ml あたり、内容量は ml
                    で入力し、ごはんを記録するときの量も ml になります。
                  </p>
                </>
              ),
              screenshot: {
                name: "food-product-new",
                alt: "ごはん商品を手動で登録する画面。商品名・メーカー名・量の単位（g・ml）・カロリーの入力欄が並んでいる",
              },
            },
          ]}
        />
      </Surface>

      <Surface title="使わなくなったごはん商品を保管庫に移す" gap="md">
        <p>
          もう食べていないキトン用のごはんなど、使わなくなった商品は保管庫に移せます。保管庫の商品は、ごはん商品一覧や、ごはんを記録するときの選択肢に表示されません。これまでのごはんの記録は変わりません。
        </p>
        <HelpSteps
          steps={[
            {
              title:
                "「ごはん商品一覧」で、商品の「保管庫に移動する」（箱のアイコン）を押し、「移動する」を押します",
              action: <HelpShortcuts target="food-products" />,
              body: (
                <p>
                  ごはんプリセットに使っている商品は移せません。先にプリセットを編集して別の商品に変えるか、プリセットを削除してください。
                </p>
              ),
              screenshot: {
                name: "food-product-archive-dialog",
                alt: "ごはん商品を保管庫に移動するか確かめるダイアログ。「移動する」と「キャンセル」が並んでいる",
              },
            },
            {
              title:
                "また使うときは、「ごはん商品一覧」の「保管庫」を開き、商品の「戻す」を押します",
              body: (
                <p>
                  保管庫にあるあいだは、商品の編集・削除はできません。変えたいときは、先に保管庫から戻してください。
                </p>
              ),
              screenshot: {
                name: "food-product-archive",
                alt: "ごはん商品の保管庫の画面。保管庫に移した商品と、「戻す」ボタンが表示されている",
              },
            },
          ]}
        />
      </Surface>

      <Surface title="ごはんの時間を登録する" gap="md">
        <HelpSteps
          steps={[
            {
              title: "家の設定の「ごはんの時間」を開き、時刻を選んで追加します",
              action: <HelpShortcuts target="feeding-schedules" />,
              body: (
                <>
                  <p>
                    登録した時間に、家のメンバーへ「ごはんの時間です」とお知らせします（日本時間）。
                  </p>
                  <p>
                    「記録がないときに確認の通知をする」にチェックを入れると、時間の前後にどのねこのごはんの記録もないときに、ごはんの時間の1時間後（次のごはんの時間との中間のほうが早ければ中間）に「ごはんはあげましたか？」と確認します。
                  </p>
                </>
              ),
              screenshot: {
                name: "feeding-schedules",
                alt: "ごはんの時間の画面。登録したごはんの時間と、時間を追加するフォームが並んでいる",
              },
            },
          ]}
        />
        <p>
          お知らせを受け取るには、端末の通知をオンにする必要があります。くわしくは
          <Link href={helpHref("notifications")} className={styles.inlineLink}>
            通知の設定
          </Link>
          を見てください。
        </p>
      </Surface>

      <Surface title="ごはんプリセットを登録する" gap="md">
        <p>
          よくあげるごはんの商品と量の組み合わせを、ごはんプリセットとして登録できます。家の設定の「ごはんプリセット一覧」から登録すると、ごはんを記録するときにプリセットを選ぶだけで、商品と量が入力されます。くわしくは
          <Link
            href={helpHref("feeding-presets")}
            className={styles.inlineLink}
          >
            「ごはんプリセット」とは？
          </Link>
          を見てください。
        </p>
      </Surface>
    </HelpArticle>
  );
}

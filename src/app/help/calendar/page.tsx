import { HelpArticle } from "@/presentation/help/HelpArticle";
import styles from "@/presentation/help/HelpContent.module.css";
import { HelpSteps } from "@/presentation/help/HelpSteps";
import { getHelpTopic } from "@/presentation/help/topics";
import { pageMeta } from "@/presentation/shared/pageMeta";
import { Surface } from "@/presentation/shared/Surface";

const SLUG = "calendar";

export const meta = pageMeta({
  title: getHelpTopic(SLUG).title,
  canonical: true,
});

export default function CalendarHelpPage() {
  return (
    <HelpArticle
      slug={SLUG}
      lead={
        <p>
          Google カレンダーや iPhone
          のカレンダーなど、ふだん使っているカレンダーアプリに、ねこの掃除・通院・服薬の予定と誕生日を表示できます。CANSHI
          で発行した URL を、カレンダーアプリに「URL
          で追加するカレンダー」として登録します。
        </p>
      }
      related={["notifications", "records"]}
    >
      <Surface title="連携のしかた" gap="md">
        <HelpSteps
          steps={[
            {
              title: "カレンダーの URL を発行します",
              body: (
                <>
                  <p>
                    設定の「外部接続」の「カレンダー連携」を開き、「URL
                    を発行する」を押します。表示された URL
                    を「コピーする」でコピーします。
                  </p>
                  <p>
                    URL
                    は、発行したときだけ表示します。画面を閉じる前に、カレンダーアプリに登録してください。
                  </p>
                </>
              ),
              screenshot: {
                name: "calendar-feed-issued",
                alt: "カレンダー連携の画面で URL を発行したところ。カレンダーの URL とコピーするボタンが表示されている",
              },
            },
            {
              title: "カレンダーアプリに URL を登録します",
              body: (
                <>
                  <p>
                    カレンダーアプリの、URL
                    でカレンダーを追加する（照会・購読する）画面に、コピーした
                    URL を貼り付けます。たとえば次の場所から追加できます。
                  </p>
                  <ul className={styles.points}>
                    <li>
                      Google カレンダー：パソコンのブラウザで Google
                      カレンダーを開き、「他のカレンダー」の「＋」から「URL
                      で追加」を選びます（スマートフォンのアプリからは追加できません）。
                    </li>
                    <li>
                      iPhone・iPad
                      のカレンダー：カレンダーアプリの「カレンダー」から「カレンダーを追加」の「照会カレンダーを追加」を選びます。
                    </li>
                    <li>
                      Mac
                      のカレンダー：「ファイル」メニューの「新規照会カレンダー」を選びます。
                    </li>
                  </ul>
                  <p>
                    画面の場所や名前は、カレンダーアプリやそのバージョンによって異なります。くわしくは、お使いのカレンダーアプリのヘルプを見てください。
                  </p>
                </>
              ),
            },
            {
              title: "カレンダーアプリに、ねこの予定が表示されます",
              body: (
                <p>
                  予定を開くと、CANSHI
                  の記録のページへのリンクがあります。記録を変えてから予定に反映されるまでの時間は、カレンダーアプリが
                  URL を読み直す間隔によります（数時間かかることもあります）。
                </p>
              ),
            },
          ]}
        />
      </Surface>

      <Surface title="表示する予定" gap="md">
        <p>
          あなたが所属しているすべての家のねこの、次の予定を表示します。メモリーに移したねこの予定は表示しません。
        </p>
        <ul className={styles.points}>
          <li>
            掃除：次回の予定日。一度も記録していない掃除や、無効にした掃除は表示しません。掃除を記録すると、次の予定日に移ります。
          </li>
          <li>通院：通院記録に入れた、今日以降の次回の受診予定。</li>
          <li>
            服薬：服用中で終了予定日を入れた薬の、開始日から終了予定日まで。
          </li>
          <li>誕生日：生年月日を日まで登録したねこの誕生日（毎年）。</li>
        </ul>
        <p>
          カレンダーアプリに表示するのは、ねこの名前と予定の名前だけです。通院の理由などのくわしい記録は表示しません。
        </p>
      </Surface>

      <Surface title="URL を管理する" gap="md">
        <ul className={styles.points}>
          <li>
            URL
            を知っている人は、だれでもねこの予定を見られます。ほかの人に見せないでください。
          </li>
          <li>
            URL
            がわからなくなったときや、漏れたおそれのあるときは、「カレンダー連携」の「URL
            を作り直す」を押してください。今の URL は使えなくなるので、新しい
            URL を登録し直してください。
          </li>
          <li>
            連携をやめるときは「停止する」を押し、カレンダーアプリからも購読を削除してください。カレンダーアプリにすでに表示されている予定は、アプリで削除するまで残ることがあります。
          </li>
          <li>
            「カレンダー連携」では、カレンダーアプリが最後に URL
            を読んだ日時を確認できます。
          </li>
        </ul>
      </Surface>
    </HelpArticle>
  );
}

import { HelpArticle } from "@/presentation/help/HelpArticle";
import styles from "@/presentation/help/HelpContent.module.css";
import { HelpSteps } from "@/presentation/help/HelpSteps";
import { getHelpTopic } from "@/presentation/help/topics";
import { ADD_TO_HOME_SCREEN_HELP_SLUG } from "@/presentation/pwa/installBanner";
import { pageMeta } from "@/presentation/shared/pageMeta";
import { Surface } from "@/presentation/shared/Surface";

const SLUG = ADD_TO_HOME_SCREEN_HELP_SLUG;

export const meta = pageMeta({
  title: getHelpTopic(SLUG).title,
  canonical: true,
});

export default function AddToHomeScreenHelpPage() {
  return (
    <HelpArticle
      slug={SLUG}
      lead={
        <>
          <p>
            CANSHI
            をホーム画面に追加すると、アプリと同じようにホーム画面のアイコンからすぐに開けます。
          </p>
          <p>
            iPhone・iPad
            では、ホーム画面に追加して開いたときだけ、端末に通知を受け取れます。
          </p>
        </>
      }
      related={["notifications", "households-and-cats"]}
    >
      <Surface title="iPhone・iPad で追加する" gap="md">
        <HelpSteps
          steps={[
            {
              title: "Safari で CANSHI を開きます",
              body: (
                <>
                  <p>
                    ホーム画面に追加していないときは、画面の下に案内が出ます。「追加方法」を押すと、このページが開きます。
                  </p>
                  <p>
                    Chrome
                    などほかのブラウザでも、共有メニューから同じように追加できます。
                  </p>
                </>
              ),
              screenshot: {
                name: "install-banner-ios",
                alt: "ねこ一覧の画面の下に、「ホーム画面に追加しませんか？」の案内と「追加方法」のボタンが出ている",
              },
            },
            {
              title: "画面の下（iPad では上）の共有ボタンを押します",
              body: (
                <p>
                  四角から上向きの矢印が出ているボタンです。見当たらないときは、アドレスバーの「…」から「共有」を選んでください。
                </p>
              ),
            },
            {
              title: "メニューから「ホーム画面に追加」を選びます",
              body: (
                <p>
                  見当たらないときは、メニューを下へスクロールしてください。
                </p>
              ),
            },
            {
              title: "右上の「追加」を押します",
              body: (
                <p>
                  ホーム画面に CANSHI
                  のアイコンが追加されます。以降は、このアイコンから開いてください。
                </p>
              ),
            },
          ]}
        />
      </Surface>

      <Surface title="Android で追加する" gap="md">
        <HelpSteps
          steps={[
            {
              title: "Chrome で CANSHI を開きます",
            },
            {
              title:
                "画面の下に出る「ホーム画面に追加しませんか？」の「追加する」を押します",
              body: (
                <p>
                  案内が出ないときは、右上の「︙」のメニューから「ホーム画面に追加」または「アプリをインストール」を選んでください。
                </p>
              ),
              screenshot: {
                name: "install-banner-android",
                alt: "ねこ一覧の画面の下に、「ホーム画面に追加しませんか？」の案内と「追加する」のボタンが出ている",
              },
            },
            {
              title: "確認の画面で「インストール」を押します",
            },
          ]}
        />
      </Surface>

      <Surface title="画面の下の案内について" gap="md">
        <ul className={styles.points}>
          <li>
            ホーム画面に追加していないときは、画面の下に追加を勧める案内が出ます。
          </li>
          <li>案内の「×」を押すと、その端末では 30 日間表示しません。</li>
        </ul>
      </Surface>
    </HelpArticle>
  );
}

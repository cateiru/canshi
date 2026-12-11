import householdInvitation from "../../../../public/images/help/household-invitation.webp";
import recordFeeding from "../../../../public/images/help/record-feeding.webp";
import notifications from "../assets/screenshots/notifications.webp";
import weightChart from "../assets/screenshots/weight-chart.webp";
import styles from "./Features.module.css";
import { PhoneScreenshot, type Screenshot } from "./PhoneScreenshot";
import { Section } from "./Section";

type Feature = {
  title: string;
  description: string;
  image: Screenshot;
  alt: string;
  /** 画像の見せ方（PhoneScreenshot の frame）。省略すると端末の枠に入れる */
  frame?: "phone" | "card";
};

const FEATURES: Feature[] = [
  {
    title: "家族みんなで共有",
    description:
      "いっしょにお世話をする家族を「家」としてまとめ、招待 URL を送るだけでメンバーに加えられます。誰がいつ記録したかも残るので、ごはんをあげたかどうかもすぐにわかります。",
    image: householdInvitation,
    alt: "家に招待する URL のダイアログ。家族に送る URL と、コピーするボタンがある",
  },
  {
    title: "ごはんの量とカロリーを自動で計算",
    description:
      "ごはんの商品を登録しておくと、あげた量と残した量から、食べた量とカロリーを計算します。よくあげる組み合わせはプリセットにしておけば、選ぶだけで入力できます。",
    image: recordFeeding,
    alt: "ごはんを記録する画面。日時・記録方法・プリセット・商品を選ぶ欄が並んでいる",
  },
  {
    title: "カレンダーとグラフで振り返る",
    description:
      "記録はカレンダーで日ごとに見返せます。体重やごはんの量の移り変わりはグラフで確かめられ、体調の変化に気づきやすくなります。",
    image: weightChart,
    alt: "体重の記録の画面。半年ほどのあいだに体重が増えていく様子が、折れ線のグラフで表示されている",
  },
  {
    title: "お知らせで忘れない",
    description:
      "ごはんの時間や誕生日、シャンプー・体重測定・掃除の時期をお知らせします。端末の通知をオンにすると、アプリを開いていないときも届きます。",
    image: notifications,
    alt: "スマートフォンに届いた CANSHI の通知。お水の交換の時期と、ごはんの時間を知らせている",
    frame: "card",
  },
];

/** おもな機能を、スクリーンショットと交互に並べる */
export function Features() {
  return (
    <Section
      id="features"
      title="続けやすい記録のしくみ"
      lead="毎日の記録を手早くつけて、家族で同じ情報を見られるようにします。"
      tinted
    >
      <ul className={styles.list}>
        {FEATURES.map((feature) => (
          <li key={feature.title} className={styles.item}>
            <div className={styles.text}>
              <h3 className={styles.title}>{feature.title}</h3>
              <p>{feature.description}</p>
            </div>
            <PhoneScreenshot
              image={feature.image}
              alt={feature.alt}
              frame={feature.frame}
              className={styles.screenshot}
            />
          </li>
        ))}
      </ul>
    </Section>
  );
}

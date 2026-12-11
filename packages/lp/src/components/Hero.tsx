import { ButtonLink } from "@canshi/shared/ui";
import catDetail from "../../../../public/images/help/cat-detail.webp";
import { appUrl } from "../site";
import styles from "./Hero.module.css";
import { PhoneScreenshot } from "./PhoneScreenshot";

/** ページの最初に見える帯。何のサービスかと、アプリをはじめるボタン・画面の例を置く */
export function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.inner}>
        <div className={styles.text}>
          <p className={styles.eyebrow}>愛猫の記録アプリ</p>
          <h1 id="hero-title" className={styles.title}>
            愛猫の毎日を、
            <wbr />
            家族みんなで記録しよう
          </h1>
          <p className={styles.lead}>
            CANSHI（キャンシ）は、ごはん・うんち・体重・通院など、ねこの毎日の様子を記録する
            Web
            アプリです。記録は家族で共有でき、カレンダーやグラフでいつでも振り返れます。
          </p>
          <div className={styles.actions}>
            <ButtonLink href={appUrl("/login")} variant="primary">
              はじめる
            </ButtonLink>
            <ButtonLink href={appUrl("/help")} variant="secondary">
              使い方を見る
            </ButtonLink>
          </div>
          <p className={styles.note}>
            スマートフォンやパソコンのブラウザで使えます。メールアドレスだけで登録できます。
          </p>
        </div>
        <PhoneScreenshot
          image={catDetail}
          alt="CANSHI のねこの画面。名前・プロフィールと、タイムラインなどの記録への入り口が並んでいる"
          priority
          className={styles.screenshot}
        />
      </div>
    </section>
  );
}

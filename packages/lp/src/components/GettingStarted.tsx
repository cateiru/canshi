import { ButtonLink } from "@canshi/shared/ui";
import { appUrl } from "../site";
import styles from "./GettingStarted.module.css";
import { Section } from "./Section";

const STEPS = [
  {
    title: "メールアドレスで登録",
    description:
      "メールアドレスを入れ、届いたコードを入力するだけで登録できます。パスワードは要りません。",
  },
  {
    title: "家を作り、ねこを登録",
    description:
      "家を作ってねこを登録します。家族は招待 URL を送って、家のメンバーに加えられます。",
  },
  {
    title: "記録をはじめる",
    description:
      "ねこの画面から、ごはんや体重などの記録をつけます。記録はすぐに家族にも見えます。",
  },
];

/** はじめるまでの手順と、アプリをはじめるボタン */
export function GettingStarted() {
  return (
    <Section
      id="getting-started"
      title="3 つのステップではじめる"
      lead="スマートフォンやパソコンのブラウザから、すぐにはじめられます。"
    >
      <ol className={styles.steps}>
        {STEPS.map((step, index) => (
          <li key={step.title} className={styles.step}>
            <span className={styles.number} aria-hidden="true">
              {index + 1}
            </span>
            <h3 className={styles.title}>{step.title}</h3>
            <p className={styles.description}>{step.description}</p>
          </li>
        ))}
      </ol>
      <div className={styles.actions}>
        <ButtonLink href={appUrl("/login")} variant="primary">
          はじめる
        </ButtonLink>
        <ButtonLink
          href={appUrl("/help/households-and-cats")}
          variant="secondary"
        >
          「家」と「ねこ」とは？
        </ButtonLink>
      </div>
    </Section>
  );
}

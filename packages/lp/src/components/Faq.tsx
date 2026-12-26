import type { ReactNode } from "react";
import { appUrl, REPOSITORY_URL } from "../site";
import styles from "./Faq.module.css";
import { Section } from "./Section";

type Question = {
  question: string;
  answer: ReactNode;
};

const QUESTIONS: Question[] = [
  {
    question: "費用はかかりますか？",
    answer: "いいえ。CANSHI のすべての機能を無料で使えます。",
  },
  {
    question: "アプリのインストールは必要ですか？",
    answer:
      "いいえ。スマートフォンやパソコンのブラウザで使えます。ホーム画面に追加すると、アプリのように開けます。",
  },
  {
    question: "家族といっしょに使えますか？",
    answer:
      "はい。家を作り、招待 URL を家族に送ると、同じねこの記録をいっしょに見たり記録したりできます。",
  },
  {
    question: "パスワードは必要ですか？",
    answer:
      "いいえ。ログインは、メールアドレスに届くコードで行います。パスワードを覚えておく必要はありません。",
  },
  {
    question: "記録をほかの場所に保存できますか？",
    answer:
      "はい。家の記録を CSV ファイルに書き出して、zip ファイルでダウンロードできます。",
  },
  {
    question: "退会するにはどうすればいいですか？",
    answer: (
      <>
        アプリの「アカウント設定」から、退会（アカウントの削除）できます。くわしくは
        <a href={appUrl("/help/delete-account")} className={styles.link}>
          アカウントを削除する方法
        </a>
        をご覧ください。
      </>
    ),
  },
  {
    question: "ソースコードは公開されていますか？",
    answer: (
      <>
        はい。MIT ライセンスのオープンソースとして、
        <a href={REPOSITORY_URL} className={styles.link}>
          GitHub
        </a>
        で公開しています。
      </>
    ),
  },
];

/**
 * よくある質問。JavaScript を読み込まないため、開閉は details・summary で行う。
 * FAQPage の JSON-LD は、Google のリッチリザルトが終了しているため出さない（README.md の「SEO」）
 */
export function Faq() {
  return (
    <Section id="faq" title="よくある質問" tinted>
      <div className={styles.list}>
        {QUESTIONS.map(({ question, answer }) => (
          <details key={question} className={styles.item}>
            <summary className={styles.question}>{question}</summary>
            <p className={styles.answer}>{answer}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

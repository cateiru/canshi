import { TermsIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { TERMS_ENACTED_ON } from "./constants";
import styles from "./TermsOfServiceView.module.css";
import { TERMS_ARTICLES, TERMS_PREAMBLE, type TermsClause } from "./terms";

function hasItems(
  clause: TermsClause,
): clause is Extract<TermsClause, { items: unknown }> {
  return (
    typeof clause === "object" &&
    clause !== null &&
    "lead" in clause &&
    "items" in clause
  );
}

function Clause({ clause }: { clause: TermsClause }) {
  if (!hasItems(clause)) {
    return <p>{clause}</p>;
  }
  return (
    <>
      <p>{clause.lead}</p>
      <ul className={styles.items}>
        {clause.items.map((item, index) => (
          // 号は並び順が変わらない固定の文なので、位置をキーにする
          // biome-ignore lint/suspicious/noArrayIndexKey: 固定の文の並び
          <li key={index}>{item}</li>
        ))}
      </ul>
    </>
  );
}

/** `2026-12-10` を「2026年12月10日」にする */
function formatEnactedOn(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return `${year}年${month}月${day}日`;
}

type TermsOfServiceViewProps = {
  /**
   * 未ログインで開いたときに、パンくずで戻るログイン画面の URL（ログイン後の遷移先を引き継いだもの）。
   * ログイン中は省略し、トップ・設定へ戻れるようにする
   */
  loginHref?: string;
};

/**
 * 利用規約（`/terms`）の中身。新規登録の前にも読めるよう、ログインしていなくても見られる。
 * 条の番号は `TERMS_ARTICLES` の並び順から付ける
 */
export function TermsOfServiceView({ loginHref }: TermsOfServiceViewProps) {
  return (
    <main className={styles.main}>
      <Breadcrumb
        items={
          loginHref
            ? // 未ログインではトップ・設定を開けないため、ログイン画面へ戻れるようにする
              [{ label: "ログイン", href: loginHref }, { label: "利用規約" }]
            : [
                { label: "トップ", href: "/home" },
                { label: "設定", href: "/settings" },
                { label: "利用規約" },
              ]
        }
      />

      <RecordPageHeading icon={TermsIcon}>利用規約</RecordPageHeading>
      <p>{TERMS_PREAMBLE}</p>

      {TERMS_ARTICLES.map((article, articleIndex) => (
        <Surface
          key={article.id}
          id={article.id}
          title={`第${articleIndex + 1}条（${article.title}）`}
          titleId={`${article.id}-heading`}
          gap="sm"
        >
          {article.clauses.length === 1 ? (
            <Clause clause={article.clauses[0]} />
          ) : (
            <ol className={styles.clauses}>
              {article.clauses.map((clause, clauseIndex) => (
                // 項は並び順が番号になる固定の文なので、位置をキーにする
                // biome-ignore lint/suspicious/noArrayIndexKey: 固定の文の並び
                <li key={clauseIndex}>
                  <Clause clause={clause} />
                </li>
              ))}
            </ol>
          )}
        </Surface>
      ))}

      <p className={styles.enactedOn}>
        制定日：
        <time dateTime={TERMS_ENACTED_ON}>
          {formatEnactedOn(TERMS_ENACTED_ON)}
        </time>
      </p>
    </main>
  );
}

import type { ReactNode } from "react";
import type { IconType } from "react-icons";
import { Breadcrumb } from "@/components/ui";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import {
  formatLegalDate,
  type LegalClause,
  type LegalNumbering,
  type LegalSection,
  legalSectionHeading,
} from "./document";
import styles from "./LegalDocumentView.module.css";

function hasItems(
  clause: LegalClause,
): clause is Extract<LegalClause, { items: unknown }> {
  return (
    typeof clause === "object" &&
    clause !== null &&
    "lead" in clause &&
    "items" in clause
  );
}

function Clause({ clause }: { clause: LegalClause }) {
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

type LegalDocumentViewProps = {
  /** ページの見出し（「利用規約」など）。パンくずにも使う */
  title: string;
  icon: IconType;
  /** 見出しのすぐ下に出す前文 */
  preamble: ReactNode;
  sections: LegalSection[];
  numbering: LegalNumbering;
  /** 定めた日（`YYYY-MM-DD`）。末尾に「制定日」として出す */
  enactedOn: string;
  /**
   * 未ログインで開いたときに、パンくずで戻るログイン画面の URL（ログイン後の遷移先を引き継いだもの）。
   * ログイン中は省略し、トップ・設定へ戻れるようにする
   */
  loginHref?: string;
};

/**
 * 利用規約（`/terms`）・プライバシーポリシー（`/privacy`）の中身。新規登録の前にも読めるよう、
 * ログインしていなくても見られる。条・節ごとに面に分け、番号は `sections` の並び順から付ける
 */
export function LegalDocumentView({
  title,
  icon,
  preamble,
  sections,
  numbering,
  enactedOn,
  loginHref,
}: LegalDocumentViewProps) {
  return (
    <main className={styles.main}>
      <Breadcrumb
        items={
          loginHref
            ? // 未ログインではトップ・設定を開けないため、ログイン画面へ戻れるようにする
              [{ label: "ログイン", href: loginHref }, { label: title }]
            : [
                { label: "トップ", href: "/home" },
                { label: "設定", href: "/settings" },
                { label: title },
              ]
        }
      />

      <RecordPageHeading icon={icon}>{title}</RecordPageHeading>
      <p>{preamble}</p>

      {sections.map((section, index) => (
        <Surface
          key={section.id}
          id={section.id}
          title={legalSectionHeading(numbering, index, section.title)}
          titleId={`${section.id}-heading`}
          gap="sm"
        >
          {section.clauses.length === 1 ? (
            <Clause clause={section.clauses[0]} />
          ) : (
            <ol className={styles.clauses}>
              {section.clauses.map((clause, clauseIndex) => (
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
        <time dateTime={enactedOn}>{formatLegalDate(enactedOn)}</time>
      </p>
    </main>
  );
}

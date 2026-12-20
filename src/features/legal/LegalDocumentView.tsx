import { Fragment, type ReactNode } from "react";
import type { IconType } from "react-icons";
import { Breadcrumb } from "@/components/ui";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import {
  formatLegalDate,
  hasItems,
  isInForce,
  type LegalAmendment,
  type LegalClause,
  type LegalNumbering,
  type LegalSection,
  type LegalText,
  legalSectionHeading,
  revisionRuns,
} from "./document";
import { LegalDiff } from "./LegalDiff";
import styles from "./LegalDocumentView.module.css";

/** 本文の文。最後の改定で変わった文も、改定後の文だけを出す */
function CurrentText({ text }: { text: LegalText }) {
  return revisionRuns(text, "after").map(({ content }, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: 固定の文の並び
    <Fragment key={index}>{content}</Fragment>
  ));
}

function Clause({ clause }: { clause: LegalClause }) {
  if (!hasItems(clause)) {
    return (
      <p>
        <CurrentText text={clause} />
      </p>
    );
  }
  return (
    <>
      <p>
        <CurrentText text={clause.lead} />
      </p>
      <ul className={styles.items}>
        {clause.items.filter(isInForce).map((item, index) => (
          // 号は並び順が変わらない固定の文なので、位置をキーにする
          // biome-ignore lint/suspicious/noArrayIndexKey: 固定の文の並び
          <li key={index}>
            <CurrentText text={item} />
          </li>
        ))}
      </ul>
    </>
  );
}

function LegalDate({ date }: { date: string }) {
  return <time dateTime={date}>{formatLegalDate(date)}</time>;
}

/**
 * 最後の改定の内容。適用を始める日の前にも後にも読まれるため、どちらの時点でも通じる文にする
 */
function Amendment({
  amendment,
  sections,
  numbering,
}: {
  amendment: LegalAmendment;
  sections: LegalSection[];
  numbering: LegalNumbering;
}) {
  return (
    <Surface
      id="latest-amendment"
      title={`${formatLegalDate(amendment.effectiveOn)}の改定`}
      titleId="latest-amendment-heading"
      gap="sm"
    >
      <p>
        このページの本文は改定後の内容で、
        <LegalDate date={amendment.effectiveOn} />
        から適用します。この日より前は、改定前の内容を適用します。変わるのは次の点で、ほかの内容は変わりません。
      </p>
      <ul className={styles.items}>
        {amendment.summary.map((item, index) => (
          // 並び順が変わらない固定の文なので、位置をキーにする
          // biome-ignore lint/suspicious/noArrayIndexKey: 固定の文の並び
          <li key={index}>{item}</li>
        ))}
      </ul>
      <LegalDiff sections={sections} numbering={numbering} />
    </Surface>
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
  /** 最後の改定。改定したことがなければ省略する */
  amendment?: LegalAmendment;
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
  amendment,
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

      {amendment ? (
        <Amendment
          amendment={amendment}
          sections={sections}
          numbering={numbering}
        />
      ) : null}

      {sections.map((section, index) => {
        const clauses = section.clauses.filter((clause) =>
          isInForce(hasItems(clause) ? clause.lead : clause),
        );
        return (
          <Surface
            key={section.id}
            id={section.id}
            title={legalSectionHeading(numbering, index, section.title)}
            titleId={`${section.id}-heading`}
            gap="sm"
          >
            {clauses.length === 1 ? (
              <Clause clause={clauses[0]} />
            ) : (
              <ol className={styles.clauses}>
                {clauses.map((clause, clauseIndex) => (
                  // 項は並び順が番号になる固定の文なので、位置をキーにする
                  // biome-ignore lint/suspicious/noArrayIndexKey: 固定の文の並び
                  <li key={clauseIndex}>
                    <Clause clause={clause} />
                  </li>
                ))}
              </ol>
            )}
          </Surface>
        );
      })}

      <div className={styles.dates}>
        <p>
          制定日：
          <LegalDate date={enactedOn} />
        </p>
        {amendment ? (
          <p>
            改定日：
            <LegalDate date={amendment.effectiveOn} />
          </p>
        ) : null}
      </div>
    </main>
  );
}

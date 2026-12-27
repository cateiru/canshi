import type { IconType } from "react-icons";
import { TbChevronLeft, TbChevronRight } from "react-icons/tb";
import { ButtonLink } from "@/components/ui";
import { PublicPageBreadcrumb } from "@/features/auth/presentation/PublicPageBreadcrumb";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import {
  type LegalAmendment,
  type LegalNumbering,
  type LegalRevision,
  legalSectionHeading,
  revisedTexts,
  revisionRuns,
} from "./document";
import { InlineLink } from "./InlineLink";
import styles from "./LegalChangesView.module.css";
import { LegalDate } from "./LegalDate";

const SIDES = {
  before: { label: "改定前", sign: "−", Mark: "del" },
  after: { label: "改定後", sign: "＋", Mark: "ins" },
} as const;

/** 変わった文の、改定前・改定後のどちらかの行。その時点になかった文では何も出さない */
function DiffLine({
  text,
  side,
}: {
  text: LegalRevision;
  side: keyof typeof SIDES;
}) {
  const runs = revisionRuns(text, side);
  if (runs.length === 0) {
    return null;
  }
  const { label, sign, Mark } = SIDES[side];
  // まるごと足した・消した文は、行の色だけで分かるため、語句の印を目立たせない
  const isPartial = runs.some(({ isChanged }) => !isChanged);
  return (
    <li className={`${styles.line} ${styles[side]}`}>
      <span className={styles.sign} aria-hidden="true">
        {sign}
      </span>
      <p>
        <span className={styles.visuallyHidden}>{label}：</span>
        {runs.map(({ content, isChanged }, index) =>
          isChanged ? (
            <Mark
              // biome-ignore lint/suspicious/noArrayIndexKey: 固定の文の並び
              key={index}
              className={isPartial ? styles.changed : styles.whole}
            >
              {content}
            </Mark>
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: 固定の文の並び
            <span key={index}>{content}</span>
          ),
        )}
      </p>
    </li>
  );
}

/** 前後の改定へ移動するリンクと、表示中の改定の日付。その先に改定がない側には何も出さない */
function AmendmentNav({
  effectiveOn,
  prevHref,
  nextHref,
}: {
  effectiveOn: string;
  prevHref?: string;
  nextHref?: string;
}) {
  return (
    <nav className={styles.nav} aria-label="表示する改定">
      <span className={styles.navSlot}>
        {prevHref ? (
          <ButtonLink
            href={prevHref}
            variant="secondary"
            leftIcon={TbChevronLeft}
          >
            前の改定
          </ButtonLink>
        ) : null}
      </span>
      <span className={styles.navLabel} aria-current="page">
        <LegalDate date={effectiveOn} />
      </span>
      <span className={styles.navSlot}>
        {nextHref ? (
          <ButtonLink
            href={nextHref}
            variant="secondary"
            rightIcon={TbChevronRight}
          >
            次の改定
          </ButtonLink>
        ) : null}
      </span>
    </nav>
  );
}

type LegalChangesViewProps = {
  /** 規約・ポリシーの名前（「プライバシーポリシー」など） */
  documentTitle: string;
  /** 規約・ポリシーのページの URL。ログイン画面から開いたときの `callbackUrl` を引き継いだもの */
  documentHref: string;
  icon: IconType;
  numbering: LegalNumbering;
  /** すべての改定（新しい順） */
  amendments: LegalAmendment[];
  /** 表示する改定 */
  amendment: LegalAmendment;
  /** 改定ごとの差分のページの URL を返す */
  getHref: (amendment: LegalAmendment) => string;
  /** ログイン画面から開いたときに引き継いだ、ログイン後の遷移先（`sanitizeCallbackUrl` で確かめたもの） */
  callbackUrl: string;
};

/**
 * 改定前と改定後の差分のページ（`/privacy/changes`）の中身。1 つの改定で変わった文だけを、条・節ごとに
 * 面に分けて並べ、前後の改定へ移動できるようにする
 */
export function LegalChangesView({
  documentTitle,
  documentHref,
  icon,
  numbering,
  amendments,
  amendment,
  getHref,
  callbackUrl,
}: LegalChangesViewProps) {
  const { effectiveOn, summary, sections } = amendment;
  const index = amendments.indexOf(amendment);
  const older = amendments[index + 1];
  const newer = amendments[index - 1];
  return (
    <main className={styles.main}>
      <PublicPageBreadcrumb
        callbackUrl={callbackUrl}
        items={[
          { label: documentTitle, href: documentHref },
          { label: "差分" },
        ]}
      />

      <RecordPageHeading icon={icon}>{documentTitle}の差分</RecordPageHeading>

      <AmendmentNav
        effectiveOn={effectiveOn}
        prevHref={older && getHref(older)}
        nextHref={newer && getHref(newer)}
      />

      <p>
        <LegalDate date={effectiveOn} />
        から適用する改定です。この改定で変わる文だけを並べています。最新の全文は
        <InlineLink href={documentHref}>{documentTitle}</InlineLink>
        をご覧ください。
      </p>
      <ul className={styles.summary}>
        {summary.map((item, itemIndex) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 固定の文の並び
          <li key={itemIndex}>{item}</li>
        ))}
      </ul>
      <p>
        「−」の行が改定前、「＋」の行が改定後の文です。文の一部だけが変わるところは、変わる語句に色を付けています。
      </p>

      {sections.map((section, sectionIndex) => {
        const texts = revisedTexts(section);
        if (texts.length === 0) {
          return null;
        }
        return (
          <Surface
            key={section.id}
            title={legalSectionHeading(numbering, sectionIndex, section.title)}
            titleId={`${section.id}-heading`}
            gap="sm"
          >
            <ul className={styles.lines}>
              {texts.flatMap((text, textIndex) =>
                (["before", "after"] as const).map((side) => (
                  <DiffLine
                    // biome-ignore lint/suspicious/noArrayIndexKey: 固定の文の並び
                    key={`${textIndex}-${side}`}
                    text={text}
                    side={side}
                  />
                )),
              )}
            </ul>
          </Surface>
        );
      })}
    </main>
  );
}

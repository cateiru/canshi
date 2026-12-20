import { Heading } from "@/components/ui";
import {
  type LegalNumbering,
  type LegalRevision,
  type LegalSection,
  legalSectionHeading,
  revisedTexts,
  revisionRuns,
} from "./document";
import styles from "./LegalDiff.module.css";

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

/**
 * 最後の改定の、改定前と改定後の差分。変わった文だけを、条・節ごとに並べる。長いため閉じておき、
 * JavaScript が動かなくても開けるよう `<details>` を使う
 */
export function LegalDiff({
  sections,
  numbering,
}: {
  sections: LegalSection[];
  numbering: LegalNumbering;
}) {
  return (
    <details className={styles.diff}>
      <summary className={styles.summary}>改定前と改定後の差分を見る</summary>
      <div className={styles.content}>
        <p className={styles.legend}>
          「−」の行が改定前、「＋」の行が改定後の文です。文の一部だけが変わったところは、変わった語句に色を付けています。
        </p>
        {sections.map((section, index) => {
          const texts = revisedTexts(section);
          if (texts.length === 0) {
            return null;
          }
          return (
            <section key={section.id} className={styles.section}>
              <Heading level={3} size="sm">
                <a href={`#${section.id}`} className={styles.sectionLink}>
                  {legalSectionHeading(numbering, index, section.title)}
                </a>
              </Heading>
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
            </section>
          );
        })}
      </div>
    </details>
  );
}

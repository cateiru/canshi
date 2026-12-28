import type { ReactNode } from "react";
import styles from "./Section.module.css";

type SectionProps = {
  /** ページ内リンク（`#features` など）の行き先と、見出しの id のもとにする */
  id: string;
  title: string;
  /** 見出しの下の説明 */
  lead?: ReactNode;
  /** 背景を淡い面にして、前後の帯と分ける */
  tinted?: boolean;
  children: ReactNode;
};

/** LP の帯 1 つ分。見出し（h2）と説明を置き、中身を最大幅に収める */
export function Section({
  id,
  title,
  lead,
  tinted = false,
  children,
}: SectionProps) {
  const titleId = `${id}-title`;
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={[styles.section, tinted && styles.tinted]
        .filter(Boolean)
        .join(" ")}
    >
      <div className={styles.inner}>
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {lead ? <p className={styles.lead}>{lead}</p> : null}
        </header>
        {children}
      </div>
    </section>
  );
}

import { AnchorLink, type LinkComponentProps } from "../Link/Link";
import styles from "./Footer.module.css";

/** フッターに並べるリンク（利用規約など） */
export type FooterLink = {
  label: string;
  href: string;
};

export type FooterProps = LinkComponentProps & {
  /** 表示するアプリのバージョン（`package.json` の `version`） */
  version: string;
  /** バージョンのリンク先（更新情報のページ） */
  versionHref?: string;
  /** バージョンの前に並べるリンク。アプリごとのページの URL は、使う側で渡す */
  links?: FooterLink[];
};

export function Footer({
  version,
  versionHref = "/release-notes",
  links = [],
  linkComponent: Link = AnchorLink,
}: FooterProps) {
  return (
    <footer className={styles.footer}>
      {/* 1 行目にリンクとバージョン、2 行目にコピーライトを置く */}
      <div className={styles.row}>
        {links.length > 0 && (
          <nav aria-label="フッター">
            <ul className={styles.row}>
              {links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className={`${styles.link} ${styles.muted}`}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <Link href={versionHref} className={`${styles.link} ${styles.muted}`}>
          v{version}
        </Link>
      </div>
      <p className={styles.muted}>
        © 2026{" "}
        <a
          href="https://cateiru.com"
          target="_blank"
          rel="noreferrer"
          className={`${styles.link} ${styles.plainLink}`}
        >
          cateiru
        </a>
      </p>
    </footer>
  );
}

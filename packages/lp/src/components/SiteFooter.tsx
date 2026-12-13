import { appUrl, REPOSITORY_URL } from "../site";
import styles from "./SiteFooter.module.css";

const LINKS = [
  { label: "ヘルプ", href: appUrl("/help") },
  { label: "利用規約", href: appUrl("/terms") },
  { label: "プライバシーポリシー", href: appUrl("/privacy") },
  { label: "GitHub", href: REPOSITORY_URL },
];

/**
 * ページ下部のリンクとコピーライト。メインアプリのフッター（@canshi/shared の Footer）と同じ並びにするが、
 * LP はアプリのバージョンを持たないため、バージョンの代わりにアプリのページへのリンクを並べる
 */
export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <nav aria-label="フッター">
        <ul className={styles.links}>
          {LINKS.map((link) => (
            <li key={link.href}>
              <a href={link.href} className={styles.link}>
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <p>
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

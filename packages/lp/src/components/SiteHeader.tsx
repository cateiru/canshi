import { ButtonLink } from "@canshi/shared/ui";
import iconUrl from "../../../../public/icons/icon.svg?url";
import { appUrl } from "../site";
import styles from "./SiteHeader.module.css";

type SiteHeaderProps = {
  /** トップページの中の帯へのリンクを出すか（404 では出さない） */
  showSectionLinks?: boolean;
};

const SECTION_LINKS = [
  { label: "機能", href: "#features" },
  { label: "はじめかた", href: "#getting-started" },
  { label: "よくある質問", href: "#faq" },
];

/** ページ上部の帯。左にロゴ（トップへのリンク）、右にページ内のリンクとアプリをはじめるボタンを置く */
export function SiteHeader({ showSectionLinks = false }: SiteHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <a href="/" className={styles.brand}>
          <img src={iconUrl} width={32} height={32} alt="" />
          <span className={styles.name}>
            <span className={styles.tagline}>愛猫の記録アプリ</span> CANSHI
          </span>
        </a>
        <div className={styles.end}>
          {showSectionLinks ? (
            <nav aria-label="ページ内" className={styles.nav}>
              <ul className={styles.navList}>
                {SECTION_LINKS.map((link) => (
                  <li key={link.href}>
                    <a href={link.href} className={styles.navLink}>
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          <ButtonLink href={appUrl("/login")} variant="primary">
            はじめる
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}

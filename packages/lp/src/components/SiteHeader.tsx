import { ButtonLink } from "@canshi/shared/ui";
import iconUrl from "../../../../public/icons/icon.svg?url";
import { appUrl } from "../site";
import styles from "./SiteHeader.module.css";

/** ページ上部の帯。左にロゴ（トップへのリンク）、右にアプリをはじめるボタンを置く */
export function SiteHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <a href="/" className={styles.brand}>
          <img src={iconUrl} width={32} height={32} alt="" />
          <span>CANSHI</span>
        </a>
        <ButtonLink href={appUrl("/login")} variant="primary">
          はじめる
        </ButtonLink>
      </div>
    </header>
  );
}

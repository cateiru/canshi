import { ButtonLink } from "@canshi/shared/ui";
import { CatFaceIcon } from "@canshi/shared/ui/RecordIcons";
import { appUrl } from "../site";
import styles from "./CallToAction.module.css";

/** ページの最後の帯。もう一度アプリをはじめるボタンを置く */
export function CallToAction() {
  return (
    <section className={styles.callToAction} aria-labelledby="cta-title">
      <CatFaceIcon size={64} aria-hidden="true" />
      <h2 id="cta-title" className={styles.title}>
        今日から、ねこの記録をはじめよう
      </h2>
      <ButtonLink href={appUrl("/login")} variant="primary">
        はじめる
      </ButtonLink>
    </section>
  );
}

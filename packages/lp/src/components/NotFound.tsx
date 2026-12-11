import { ButtonLink } from "@canshi/shared/ui";
import { appUrl } from "../site";
import styles from "./NotFound.module.css";

/** 404 のページの中身。LP のトップと、アプリへの導線を置く */
export function NotFound() {
  return (
    <section className={styles.notFound} aria-labelledby="not-found-title">
      <h1 id="not-found-title" className={styles.title}>
        ページが見つかりません
      </h1>
      <p>お探しのページは、移動したか削除された可能性があります。</p>
      <div className={styles.actions}>
        <ButtonLink href="/" variant="primary">
          トップへ戻る
        </ButtonLink>
        <ButtonLink href={appUrl("/")} variant="secondary">
          CANSHI を開く
        </ButtonLink>
      </div>
    </section>
  );
}

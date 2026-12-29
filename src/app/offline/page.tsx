import { pageMeta } from "@/presentation/shared/pageMeta";
import type { PageHandle } from "../root";
import styles from "./page.module.css";

export const meta = pageMeta({
  title: "オフライン",
});

export const handle: PageHandle = { isScriptless: true };

/** オフラインのときに、Service Worker（`public/sw.js`）がどのページの代わりにも返すページ */
export default function OfflinePage() {
  return (
    <main className={styles.main}>
      <h1>オフラインです</h1>
      <p>
        インターネットに接続されていないため、ページを表示できません。
        <br />
        接続を確認してから、もう一度お試しください。
      </p>
    </main>
  );
}

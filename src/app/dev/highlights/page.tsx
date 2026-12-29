import { HighlightCard } from "@/presentation/highlights/HighlightCard";
import styles from "./page.module.css";
import { HIGHLIGHT_SAMPLE_SECTIONS } from "./samples";

/**
 * ハイライトのカードを、グラフの種類ごとに固定の値で並べる開発用ページ。
 * 本物のカードは記録と「きょう」で変わるため、VRT（e2e/app/vrt.spec.ts）ではこちらを撮って見た目を確かめる。
 * 本番では表示しない（`src/app/dev/layout.tsx`）
 */
export default function HighlightsDevPage() {
  return (
    <main className={styles.main}>
      <h1 className={styles.title}>ハイライトのカード</h1>
      {HIGHLIGHT_SAMPLE_SECTIONS.map(({ title, highlights }) => (
        <section key={title} className={styles.section}>
          <h2 className={styles.heading}>{title}</h2>
          <ul className={styles.grid}>
            {highlights.map((highlight) => (
              <li key={highlight.kind}>
                <HighlightCard catId="dev-cat" highlight={highlight} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}

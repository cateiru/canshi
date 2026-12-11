import styles from "./PhoneScreenshot.module.css";

/** Astro が画像の import で返す値のうち、使うもの */
export type Screenshot = {
  src: string;
  width: number;
  height: number;
};

type PhoneScreenshotProps = {
  image: Screenshot;
  alt: string;
  /**
   * 最初の画面に見える画像は先に読み込み、それ以外はスクロールして近づいたときに読み込む
   */
  priority?: boolean;
  className?: string;
};

/**
 * スマートフォンの画面のスクリーンショットを、端末の枠に入れて見せる。画像はヘルプと同じもの
 * （リポジトリルートの public/images/help/。撮り直し方は src/features/help/README.md）
 */
export function PhoneScreenshot({
  image,
  alt,
  priority = false,
  className,
}: PhoneScreenshotProps) {
  return (
    <div className={[styles.frame, className].filter(Boolean).join(" ")}>
      <img
        src={image.src}
        width={image.width}
        height={image.height}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        decoding={priority ? undefined : "async"}
        fetchPriority={priority ? "high" : undefined}
        className={styles.screen}
      />
    </div>
  );
}

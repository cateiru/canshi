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
   * 見せ方。`phone` は端末の枠に入れて上のほうだけを見せ、`card` は枠を付けずに全体を角丸で見せる
   * （通知のように、アプリの画面ではないスクリーンショット）
   */
  frame?: "phone" | "card";
  /**
   * 最初の画面に見える画像は先に読み込み、それ以外はスクロールして近づいたときに読み込む
   */
  priority?: boolean;
  className?: string;
};

/**
 * スマートフォンのスクリーンショットを見せる。画像は、ヘルプと同じもの（リポジトリルートの
 * public/images/help/。撮り直し方は src/presentation/help/README.md）と、LP のためのもの
 * （src/assets/screenshots/）がある
 */
export function PhoneScreenshot({
  image,
  alt,
  frame = "phone",
  priority = false,
  className,
}: PhoneScreenshotProps) {
  return (
    <div className={[styles[frame], className].filter(Boolean).join(" ")}>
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

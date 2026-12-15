import type { CSSProperties, HTMLAttributes } from "react";
import styles from "./CatEarFrame.module.css";

/**
 * 見た目の種類。
 * - outlined: 枠線で囲む（Card など。既定）
 * - elevated: 影を落としてページの上に浮かせる（Modal など）。角丸を大きくし、枠線はコントラストを
 *   上げたときだけ付ける。猫耳は大きくして、先を丸める
 */
export type CatEarFrameVariant = "outlined" | "elevated";

export type CatEarFrameProps = HTMLAttributes<HTMLDivElement> & {
  variant?: CatEarFrameVariant;
};

/*
 * elevated の猫耳の形（単位は px）。耳の幅・高さ・2 つの耳の間・先を丸める長さ（頂点から辺に沿って
 * どこまでを曲線にするか）。高さは、付け根（枠線の太さの中心）から頂点まで
 */
const ELEVATED_EAR = { width: 12, height: 11, gap: 5, tip: 3 };
/* 枠線を隠すため、塗りだけを耳の付け根より下へ伸ばす長さ */
const ELEVATED_EAR_FILL_EXTENSION = 2;

function round(value: number) {
  return Number(value.toFixed(2));
}

/** 左端が x の耳の、付け根の左から頂点を通って付け根の右までの線（先は二次ベジェ曲線で丸める） */
function earOutline(x: number) {
  const { width, height, tip } = ELEVATED_EAR;
  const apexX = x + width / 2;
  const side = Math.hypot(width / 2, height);
  const dx = ((width / 2) * tip) / side;
  const dy = (height * tip) / side;
  return `M${x},${height} L${round(apexX - dx)},${round(dy)} Q${apexX},0 ${round(apexX + dx)},${round(dy)} L${x + width},${height}`;
}

/** 耳の塗り。付け根より下へ伸ばして閉じ、付け根の下の枠線を隠す */
function earFill(x: number) {
  const { width, height } = ELEVATED_EAR;
  const bottom = height + ELEVATED_EAR_FILL_EXTENSION;
  return `${earOutline(x)} L${x + width},${bottom} L${x},${bottom} Z`;
}

const ELEVATED_EAR_XS = [0, ELEVATED_EAR.width + ELEVATED_EAR.gap];
const ELEVATED_EARS_WIDTH = ELEVATED_EAR.width * 2 + ELEVATED_EAR.gap;
const ELEVATED_EARS_HEIGHT = ELEVATED_EAR.height + ELEVATED_EAR_FILL_EXTENSION;

/**
 * 左上に猫耳を模した装飾を付けた共通コンテナ。
 * Card・Modal など、ひとまとまりの面として見せる UI 要素はこのコンポーネントを土台にする。
 */
export function CatEarFrame({
  variant = "outlined",
  className,
  children,
  ...props
}: CatEarFrameProps) {
  const frameClasses = `${styles.frame} ${styles[variant]}`;
  const classes = className ? `${frameClasses} ${className}` : frameClasses;

  return (
    <div className={classes} {...props}>
      {variant === "elevated" ? (
        <svg
          className={styles.elevatedEars}
          width={ELEVATED_EARS_WIDTH}
          height={ELEVATED_EARS_HEIGHT}
          viewBox={`0 0 ${ELEVATED_EARS_WIDTH} ${ELEVATED_EARS_HEIGHT}`}
          style={
            {
              "--ear-height": `${ELEVATED_EAR.height}px`,
            } as CSSProperties
          }
          aria-hidden="true"
          focusable="false"
        >
          {/* 塗りを先に描き、枠線（コントラストを上げたときだけ見える）を上に重ねる */}
          {ELEVATED_EAR_XS.map((x) => (
            <path key={`fill-${x}`} className={styles.earFill} d={earFill(x)} />
          ))}
          {ELEVATED_EAR_XS.map((x) => (
            <path
              key={`line-${x}`}
              className={styles.earLine}
              d={earOutline(x)}
            />
          ))}
        </svg>
      ) : (
        <>
          {/* viewBox の座標はデザイントークン（space-1: 4 / space-2: 8 / space-3: 12）を px 換算した固定値 */}
          <svg
            className={styles.ears}
            viewBox="0 0 28 8"
            aria-hidden="true"
            focusable="false"
          >
            {/* polyline にして底辺のストロークは描かず、frame 自体の border-top に馴染ませる */}
            <polyline className={styles.ear} points="4,8 8,0 12,8" />
            <polyline className={styles.ear} points="16,8 20,0 24,8" />
          </svg>
          <span className={`${styles.overlay} ${styles.ears}`} />
        </>
      )}
      {children}
    </div>
  );
}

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
 * elevated の猫耳の形（単位は px）。
 * - width・height: 耳の付け根の幅と、付け根（枠線の太さの中心）から頂点までの高さ
 * - gap: 2 つの耳の付け根の間
 * - tip・base: 先と付け根の角を丸める長さ（角から辺に沿ってどこまでを曲線にするか）。付け根は
 *   枠の線から裾を広げるように丸め、枠の線からなめらかに立ち上げる
 */
const ELEVATED_EAR = { width: 12, height: 11, gap: 6, tip: 3, base: 2 };
/*
 * 耳の付け根の高さ（SVG の上端から）。SVG は枠線の外側の縁から耳の高さと枠線の太さ（1px）の分だけ上に、
 * 枠に対して整数 px の位置に置き、付け根を枠線の太さの中心（SVG の中で 0.5px 上）に合わせる。
 * SVG の位置に 0.5px の端数があると、枠が 0.5px の位置に来たときに枠線と付け根の丸め方がずれ、
 * コントラストを上げたときに耳の線と枠線の間に段差が出る
 */
const ELEVATED_EAR_BASELINE = ELEVATED_EAR.height + 0.5;
/* 枠線を隠すため、塗りだけを耳の付け根より下へ伸ばす長さ */
const ELEVATED_EAR_FILL_EXTENSION = 2;

function round(value: number) {
  return Number(value.toFixed(2));
}

/**
 * 付け根の左端が x の耳の輪郭。左の裾から頂点を通って右の裾までを、角を二次ベジェ曲線で丸めて描く
 */
function earOutline(x: number) {
  const { width, height, tip, base } = ELEVATED_EAR;
  const bottom = ELEVATED_EAR_BASELINE;
  const top = bottom - height;
  const apexX = x + width / 2;
  const side = Math.hypot(width / 2, height);
  // 辺に沿って長さ 1 進んだときの横・縦の移動量
  const ux = width / 2 / side;
  const uy = height / side;
  const right = x + width;
  return [
    `M${x - base},${bottom}`,
    `Q${x},${bottom} ${round(x + base * ux)},${round(bottom - base * uy)}`,
    `L${round(apexX - tip * ux)},${round(top + tip * uy)}`,
    `Q${apexX},${top} ${round(apexX + tip * ux)},${round(top + tip * uy)}`,
    `L${round(right - base * ux)},${round(bottom - base * uy)}`,
    `Q${right},${bottom} ${right + base},${bottom}`,
  ].join(" ");
}

/** 耳の塗り。裾より下へ伸ばして閉じ、付け根の下の枠線を隠す */
function earFill(x: number) {
  const { width, base } = ELEVATED_EAR;
  const bottom = ELEVATED_EAR_BASELINE + ELEVATED_EAR_FILL_EXTENSION;
  return `${earOutline(x)} L${x + width + base},${bottom} L${x - base},${bottom} Z`;
}

/* 左の耳の裾が、角の丸みが終わる位置（SVG の左端）から始まるようにする */
const ELEVATED_EAR_XS = [
  ELEVATED_EAR.base,
  ELEVATED_EAR.base + ELEVATED_EAR.width + ELEVATED_EAR.gap,
];
const ELEVATED_EARS_WIDTH =
  ELEVATED_EAR.width * 2 + ELEVATED_EAR.gap + ELEVATED_EAR.base * 2;
const ELEVATED_EARS_HEIGHT = Math.ceil(
  ELEVATED_EAR_BASELINE + ELEVATED_EAR_FILL_EXTENSION,
);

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

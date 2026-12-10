import type { ReactNode } from "react";
import { IconBase, type IconBaseProps } from "react-icons";
import styles from "./RecordIcons.module.css";

export type RecordIconProps = IconBaseProps & {
  monochrome?: boolean;
};

/**
 * 猫の毛の塗り（fill の値）を差し替える CSS 変数。祖先の要素で設定すると、その中のアイコンの猫を
 * その色・柄（`url(#…)` の SVG パターンなど）で塗る。未設定なら既定のクリーム色
 */
export const CAT_COAT_FILL_VARIABLE = "--illustration-cat-coat";

/**
 * 大きなイラスト（体重記録の BCS のイラストなど）の猫の塗り。2 色が混ざる毛色のときだけ設定し、
 * 小さな斑を敷き詰めた SVG パターンで塗る。未設定なら CAT_COAT_FILL_VARIABLE を使う
 */
export const CAT_COAT_TILED_FILL_VARIABLE = "--illustration-cat-coat-tiled";

/**
 * 大きなイラスト（体重記録の BCS のイラストなど）の猫の輪郭の色。内側の線で体型を見るため、
 * 黒系の毛色では塗りに沈まない色にする。未設定なら ICON_OUTLINE_STROKE_VARIABLE を使う
 */
export const CAT_LINE_VARIABLE = "--illustration-cat-line";

/** 猫の目・口の線の色を差し替える CSS 変数。濃い毛色で目・口が塗りに沈まないようにする */
export const CAT_FEATURE_STROKE_VARIABLE = "--illustration-cat-feature";

/**
 * アイコンの輪郭の線の色を差し替える CSS 変数。猫の毛色で描く範囲で、ダークテーマのときに
 * 毛色に合わせた色にする。未設定なら --color-illustration-outline
 */
export const ICON_OUTLINE_STROKE_VARIABLE = "--illustration-outline";

/** 猫の耳の内側の塗り（fill の値）を差し替える CSS 変数。`none` で耳の内側を塗らない */
export const CAT_EAR_FILL_VARIABLE = "--illustration-cat-ear";

const DEFAULT_CAT_EAR = "#f4b0a3";

/** 毛色が未設定のときの猫の塗り（クリーム色） */
export const DEFAULT_CAT_COAT = "#f5dfb7";

// 24px グリッド・1.5px 線・丸い線端。SVG のまま描画し、拡大時も鮮明に保つ。
const outlineAttributes = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: "1.5",
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

function RecordIcon({
  monochrome = false,
  className,
  fills,
  children,
  ...props
}: RecordIconProps & { fills: ReactNode }) {
  return (
    <IconBase
      attr={outlineAttributes}
      stroke={
        monochrome
          ? "currentColor"
          : "var(--illustration-outline, var(--color-illustration-outline, #2e3142))"
      }
      className={[monochrome && styles.monochrome, className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      <g className={styles.fills} stroke="none">
        {fills}
      </g>
      {children}
    </IconBase>
  );
}

// 猫の塗りと輪郭を分け、単色表示でも道具と顔を見分けられるようにする。
const catFace =
  "M5 7V2l4 2.5a12 12 0 0 1 6 0L19 2v5a4 4 0 0 1 1 2.5c0 3-3.5 5-8 5s-8-2-8-5A4 4 0 0 1 5 7Z";

function CatFill({
  transform,
  className,
}: {
  transform?: string;
  className?: string;
}) {
  return (
    <>
      <path
        className={[styles.catCoat, className].filter(Boolean).join(" ")}
        fill={DEFAULT_CAT_COAT}
        d={catFace}
        transform={transform}
      />
      <path
        className={[styles.catEar, className].filter(Boolean).join(" ")}
        fill={DEFAULT_CAT_EAR}
        d="M6.5 4.5v2l2-1Zm11 0v2l-2-1Z"
        transform={transform}
      />
    </>
  );
}

function CatOutline({
  transform,
  expression = "happy",
  facePath = catFace,
  showMouth = true,
  eyesOffsetY = 0,
}: {
  transform?: string;
  expression?: "happy" | "calm" | "unwell";
  facePath?: string;
  showMouth?: boolean;
  eyesOffsetY?: number;
}) {
  const eyes = {
    happy: "m7 9 1-1 1 1m6 0 1-1 1 1",
    calm: "M8 9h.01M16 9h.01",
    unwell: "m7 8 2 1-2 1m10-2-2 1 2 1",
  };

  return (
    <g transform={transform}>
      <path d={facePath} />
      <path
        className={styles.catFeature}
        d={eyes[expression]}
        transform={`translate(0 ${eyesOffsetY})`}
      />
      {showMouth && (
        <path
          className={styles.catFeature}
          d={expression === "unwell" ? "M11 12h2" : "m11 11 1 1 1-1"}
        />
      )}
    </g>
  );
}

export function CatFaceIcon(props: RecordIconProps) {
  const catTransform = "translate(-2.4 2.1) scale(1.2)";

  return (
    <RecordIcon {...props} fills={<CatFill transform={catTransform} />}>
      <CatOutline transform={catTransform} expression="calm" />
    </RecordIcon>
  );
}

export function FeedingIcon(props: RecordIconProps) {
  const bowl = "M3 16h18l-1.5 4a3 3 0 0 1-2.8 2H7.3a3 3 0 0 1-2.8-2Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <CatFill />
          <path fill="#e99a70" d={bowl} />
        </>
      }
    >
      <CatOutline />
      <path d={bowl} />
      <path d="M10 19h4" />
    </RecordIcon>
  );
}

export function FeedingScheduleIcon(props: RecordIconProps) {
  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <circle fill="#e99a70" cx="12" cy="12" r="10" />
          <circle fill="#fff4df" cx="12" cy="12" r="7.5" />
        </>
      }
    >
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="7.5" />
      <path d="M12 6.5V12l3.5 2M12 3v1.5M21 12h-1.5M12 21v-1.5M3 12h1.5" />
    </RecordIcon>
  );
}

export function CalorieIcon(props: RecordIconProps) {
  const catTransform = "translate(0 7)";
  const flames =
    "M5 22C1.5 20 1 15.5 2.5 12L4 14C2.5 9 6 7.5 5.5 4.5 8 5.5 9 7 9 8.5 11 6.5 10 3.5 13 1.5 12.5 5 16.5 5 16.5 8L19 5.5C18.5 9.5 22 10.5 20.5 14L22 12.5C23 17 21.5 20.5 19 22Q12 23 5 22Z";
  const leftEye =
    "M8.5 13C8.8 13.8 7.5 13.8 8 14.6L9.3 14C9.6 14.5 10 14.8 10 15.4 9.7 16.5 7.8 17 7 15.8 6.2 14.5 7.5 14.2 8.5 13Z";
  const rightEye =
    "M15.5 13C15.2 13.8 16.5 13.8 16 14.6L14.7 14C14.4 14.5 14 14.8 14 15.4 14.3 16.5 16.2 17 17 15.8 17.8 14.5 16.5 14.2 15.5 13Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path fill="#e99a70" d={flames} />
          <path fill="#f2d17b" d="M9 10c0-3 3-3 3-6 3 3 3 5 3 7Z" />
          <CatFill transform={catTransform} />
          <path fill="#ed795b" d={leftEye} />
          <path fill="#ed795b" d={rightEye} />
        </>
      }
    >
      <path d={flames} />
      <path d={catFace} transform={catTransform} />
      <path d={leftEye} strokeWidth="1" />
      <path d={rightEye} strokeWidth="1" />
      <path d="m11 18 1 1 1-1" />
    </RecordIcon>
  );
}

export function PoopIcon(props: RecordIconProps) {
  const catTransform = "translate(-1 1) scale(.8)";
  const poop =
    "M16 14c-1-1.5 2-2 1-4 3 .5 4 2.5 3 4a2 2 0 0 1 1 4h-6a2 2 0 0 1 1-4Z";
  const tray = "M2 18h20l-1 4H3Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path
            className={styles.catCoat}
            fill={DEFAULT_CAT_COAT}
            d="M5 12.5c-1.5 1.5-2 3.5-1 5.5h8l-1-5.5Z"
          />
          <CatFill transform={catTransform} />
          <path fill="#c99a72" d={poop} />
          <path fill="#d7c4e9" d={tray} />
        </>
      }
    >
      <path d="M5 12.5c-1.5 1.5-2 3.5-1 5.5m7-5.5 1 5.5M7 15v3" />
      <CatOutline transform={catTransform} expression="calm" />
      <path d={poop} />
      <path d={tray} />
    </RecordIcon>
  );
}

export function WeightIcon(props: RecordIconProps) {
  const catTransform = "translate(1.2 0) scale(.9)";
  const pan = "M3 13h18l-2 2H5Z";
  const scale = "M8 15h8l2 7H6Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <CatFill transform={catTransform} />
          <path fill="#b9ace8" d={scale} />
          <path fill="#d7c4e9" d={pan} />
          <circle fill="#fff4df" cx="12" cy="18.5" r="2" />
        </>
      }
    >
      <CatOutline transform={catTransform} expression="calm" />
      <path d={scale} />
      <path d={pan} />
      <circle cx="12" cy="18.5" r="2" />
      <path d="m12 18.5 1-1" />
    </RecordIcon>
  );
}

export function VomitIcon(props: RecordIconProps) {
  const face =
    "M4 9V3l5 3a12 12 0 0 1 6 0l5-3v6a6 6 0 0 1 1 3c0 3.5-4 6-9 6s-9-2.5-9-6a6 6 0 0 1 1-3Z";
  const vomit = "M10 15h4l.5 4H16a1.5 1.5 0 0 1 0 3H8a1.5 1.5 0 0 1 0-3h1.5Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path className={styles.catCoat} fill={DEFAULT_CAT_COAT} d={face} />
          <path
            className={styles.catEar}
            fill={DEFAULT_CAT_EAR}
            d="M5.5 5.5v3l2-1.5Zm13 0v3l-2-1.5Z"
          />
          <path fill="#b2d3aa" d={vomit} />
        </>
      }
    >
      <path d="M9.5 17.8C5.7 17.1 3 14.9 3 12a6 6 0 0 1 1-3V3l5 3a12 12 0 0 1 6 0l5-3v6a6 6 0 0 1 1 3c0 2.9-2.7 5.1-6.5 5.8" />
      <path
        className={styles.catFeature}
        d="m7 10 2 1.5L7 13m10-3-2 1.5 2 1.5"
      />
      <path className={styles.line} d="m2 14 2 .5m18-.5-2 .5" />
      <path d={vomit} />
    </RecordIcon>
  );
}

export function WaterIcon(props: RecordIconProps) {
  const bowl = "M3 17h18l-1.5 3a3 3 0 0 1-2.7 2H7.2a3 3 0 0 1-2.7-2Z";
  const drop = "M20 10s-2 2.5-2 3.5a2 2 0 0 0 4 0c0-1-2-3.5-2-3.5Z";
  const tongue = "M7.7 14.2v1.3a1.5 1.5 0 0 0 3 0v-1.3";
  const catTransform = "translate(-1 2) scale(.85)";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <CatFill transform={catTransform} />
          <path fill="#8dcde9" d={bowl} />
          <path fill="#8dcde9" d={drop} />
          <path fill="#f4b0a3" d={`${tongue}Z`} />
        </>
      }
    >
      {/* 舌の付け根を顎の輪郭に重ね、線端が顔の内側へ飛び出さないようにする。 */}
      <path d={tongue} strokeLinecap="butt" />
      <CatOutline transform={catTransform} showMouth={false} eyesOffsetY={1} />
      <path d={bowl} />
      <path d={drop} />
    </RecordIcon>
  );
}

export function ShampooIcon(props: RecordIconProps) {
  const catTransform = "translate(0 1) scale(.85)";
  const bath = "M2 15h20v2a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <CatFill transform={catTransform} />
          <path fill="#91d4c4" d={bath} />
          <circle fill="#d0eef3" cx="20" cy="5" r="2" />
          <circle fill="#d0eef3" cx="21" cy="11" r="1" />
        </>
      }
    >
      <CatOutline transform={catTransform} />
      <path d={bath} />
      <path className={styles.line} d="M5 21v1m14-1v1" />
      <circle cx="20" cy="5" r="2" />
      <circle cx="21" cy="11" r="1" />
    </RecordIcon>
  );
}

export function BrushingIcon(props: RecordIconProps) {
  const catTransform = "translate(-1 8) scale(.85)";
  // 毛先が猫の頭頂に触れるよう、斜めに傾けたブラシを頭の上に置く。
  const brushTransform = "translate(10.5 5.2) rotate(25)";
  const brushHead = "M1.5 0h6a1.5 1.5 0 0 1 0 3h-6a1.5 1.5 0 0 1 0-3Z";

  return (
    <RecordIcon {...props} fills={<CatFill transform={catTransform} />}>
      <CatOutline transform={catTransform} />
      {/* 動きを示す線。背景に直接描く。 */}
      <path className={styles.line} d="m3 5.5 3 1m-3.5 2.5 2.5.5" />
      <g transform={brushTransform}>
        <path d="M1.75 3v2m2.75-2v2m2.75-2v2" />
        <path className={styles.line} d="M4.5 0v-4" />
        {/* ブラシの頭は手前に不透明で描き、後ろの耳の線を隠す。 */}
        <path className={styles.foregroundFill} fill="#e99a70" d={brushHead} />
      </g>
    </RecordIcon>
  );
}

export function MemoIcon(props: RecordIconProps) {
  const catTransform = "translate(2 0) scale(.83)";
  const note = "M4 12h16v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z";
  const paws = "M7 12a1.5 1.5 0 0 1 3 0Zm7 0a1.5 1.5 0 0 1 3 0Z";

  return (
    <RecordIcon {...props} fills={<CatFill transform={catTransform} />}>
      <CatOutline transform={catTransform} />
      {/* 猫の顎の線をメモ用紙の塗りで隠し、用紙の縁に前足を掛ける。 */}
      <path className={styles.foregroundFill} fill="#fff4df" d={note} />
      <path d="M7.5 15.5h9m-9 3h6" />
      <path
        className={`${styles.foregroundFill} ${styles.catCoat}`}
        fill={DEFAULT_CAT_COAT}
        d={paws}
      />
    </RecordIcon>
  );
}

export function BroomIcon(props: RecordIconProps) {
  const catTransform = "translate(-1 2) scale(.75)";
  const broom = "m16 13 4 1 2 7h-9Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path
            className={styles.catCoat}
            fill={DEFAULT_CAT_COAT}
            d="M5 12.5c-2 2.5-2 5.5-1 8.5h7l.5-8.5Z"
          />
          <CatFill transform={catTransform} />
          <path fill="#f2d17b" d={broom} />
          <path fill="#e99a70" d="m16 13 4 1 .571 2-5.321-1Z" />
        </>
      }
    >
      <path d="M5 12.5c-2 2.5-2 5.5-1 8.5h7l.5-8.5M7 17v4" />
      <path className={styles.line} d="M4 20c-3 0-3-3-2-4" />
      <CatOutline transform={catTransform} expression="calm" />
      <path className={styles.line} d="m20 3-2 10.5" />
      <path d={broom} />
      <path d="m15.25 15 5.321 1" strokeLinecap="butt" />
      <path d="M18 18v3" />
    </RecordIcon>
  );
}

export function SymptomIcon(props: RecordIconProps) {
  const catTransform = "translate(-1 4) scale(.85)";
  const thermometer = "M18 16V5a2 2 0 0 1 4 0v11a3 3 0 1 1-4 0Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <CatFill transform={catTransform} />
          <ellipse fill="#f4b0a3" cx="4.5" cy="14" rx="1.5" ry="1" />
          <ellipse fill="#f4b0a3" cx="13.5" cy="14" rx="1.5" ry="1" />
          <path fill="#ffe5df" d={thermometer} />
          <path fill="#f4a397" d="M18 12h4v4a3 3 0 1 1-4 0Z" />
        </>
      }
    >
      <CatOutline transform={catTransform} expression="unwell" />
      <path d={thermometer} />
    </RecordIcon>
  );
}

export function MedicationIcon(props: RecordIconProps) {
  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <CatFill />
          <rect fill="#fff4df" x="5" y="12.5" width="14" height="7" rx="3.5" />
          <path fill="#739fdf" d="M12 12.5h3.5a3.5 3.5 0 0 1 0 7H12Z" />
        </>
      }
    >
      <CatOutline
        expression="calm"
        facePath="M7 12.85C5.1 12 4 10.8 4 9.5A4 4 0 0 1 5 7V2l4 2.5a12 12 0 0 1 6 0L19 2v5a4 4 0 0 1 1 2.5c0 1.3-1.1 2.5-3 3.35"
      />
      <rect x="5" y="12.5" width="14" height="7" rx="3.5" />
      <path d="M12 12.5v7" />
    </RecordIcon>
  );
}

export function HospitalIcon(props: RecordIconProps) {
  const catTransform = "translate(3.5 10) scale(.65)";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <rect fill="#b7d7ee" x="2" y="6" width="20" height="16" rx="3" />
          <CatFill transform={catTransform} />
        </>
      }
    >
      <path
        className={styles.line}
        d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"
      />
      <rect x="2" y="6" width="20" height="16" rx="3" />
      <CatOutline transform={catTransform} expression="calm" />
      <path d="M16 10h4m-2-2v4" />
    </RecordIcon>
  );
}

export function BirthdayIcon(props: RecordIconProps) {
  const cake =
    "M5 12h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z";
  const icing =
    "M5 12h14a2 2 0 0 1 2 2v2q-2.25 3-4.5 0-2.25 3-4.5 0-2.25 3-4.5 0-2.25 3-4.5 0v-2a2 2 0 0 1 2-2Z";
  const candle = "M10.5 12V8h3v4Z";
  const flame = "M12 1.5s-1.5 2-1.5 3a1.5 1.5 0 0 0 3 0c0-1-1.5-3-1.5-3Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path fill="#b7d7ee" d={candle} />
          <path fill="#f4b0a3" d={cake} />
          <path fill="#fff4df" d={icing} />
          <path fill="#f2d17b" d={flame} />
        </>
      }
    >
      <path d={flame} />
      <path d={candle} />
      <path d={cake} />
      <path d={icing} />
    </RecordIcon>
  );
}

export function AdoptionIcon(props: RecordIconProps) {
  const catTransform = "translate(3 8.6) scale(.75)";
  const house = "M4 9.4 12 3l8 6.4V21a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path fill="#d0e9f4" d={house} />
          <CatFill transform={catTransform} />
        </>
      }
    >
      <path d={house} />
      <path className={styles.line} d="m2 11 2-1.6m16 0 2 1.6" />
      <CatOutline transform={catTransform} expression="happy" />
    </RecordIcon>
  );
}

export function MemorialIcon(props: RecordIconProps) {
  // 花びらは中心（12, 8.5）のまわりに 5 枚並べ、花芯の塗りで花びらの根元の線を隠す
  const petalAngles = [0, 72, 144, 216, 288];
  const stem = "M12 13v9";
  const leaf = "M12 18.5c0-2.5 2-4 4.5-4 0 2.5-2 4-4.5 4Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path fill="#bfe3b4" d={leaf} />
          {petalAngles.map((angle) => (
            <ellipse
              key={angle}
              fill="#f6c6de"
              cx="12"
              cy="5.25"
              rx="2"
              ry="3"
              transform={`rotate(${angle} 12 8.5)`}
            />
          ))}
        </>
      }
    >
      <path className={styles.line} d={stem} />
      <path d={leaf} />
      {petalAngles.map((angle) => (
        <ellipse
          key={angle}
          cx="12"
          cy="5.25"
          rx="2"
          ry="3"
          transform={`rotate(${angle} 12 8.5)`}
        />
      ))}
      <circle
        className={styles.foregroundFill}
        fill="#f2d17b"
        cx="12"
        cy="8.5"
        r="2"
      />
    </RecordIcon>
  );
}

export function PhotoIcon(props: RecordIconProps) {
  const catTransform = "translate(3 5) scale(.75)";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <rect fill="#d0e9f4" x="3" y="3" width="18" height="18" rx="3" />
          <path
            className={styles.catCoat}
            fill={DEFAULT_CAT_COAT}
            d="M8 18c0-1 .8-1.8 2-2h4c1.2.2 2 1 2 2Z"
          />
          <CatFill transform={catTransform} />
          <path fill="#fff4df" d="M3 18h18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3Z" />
        </>
      }
    >
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M8 18c0-1 .8-1.8 2-2m4 0c1.2.2 2 1 2 2" strokeLinecap="butt" />
      <CatOutline transform={catTransform} />
      <path d="M3 18h18" />
    </RecordIcon>
  );
}

export function ExpenseIcon(props: RecordIconProps) {
  const catTransform = "translate(1.5 0) scale(.8)";
  const body = "M8 11C6.5 13 6 17 6.5 21Q12 23 18 21C18.5 17 18 13 16 11";
  const coinTransform = "rotate(15 15 16.25)";
  const paw = "M8.5 15.5 11 16a1.5 1.5 0 0 1-.5 3L8 18";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path className={styles.catCoat} fill={DEFAULT_CAT_COAT} d={body} />
          <path fill="#e99a70" d="M8 11h8v2H8Z" />
        </>
      }
    >
      <path d={body} />
      <path d="M8 12.5h8" />
      {/* 胴体と首輪の線を顔の塗りで隠し、小判と抱える手をさらに手前に重ねる。 */}
      <g stroke="none">
        <CatFill transform={catTransform} className={styles.foregroundFill} />
      </g>
      <CatOutline transform={catTransform} expression="calm" />
      <g transform={coinTransform}>
        <ellipse
          className={styles.foregroundFill}
          fill="#f2d17b"
          cx="15"
          cy="16.25"
          rx="5.25"
          ry="6.25"
        />
        <path
          d="M12.5 13.75h5m-5 2.5h5m-5 2.5h5"
          stroke={props.monochrome ? "currentColor" : "#d2a52a"}
          strokeWidth="1"
        />
      </g>
      <path
        className={`${styles.foregroundFill} ${styles.catCoat}`}
        fill={DEFAULT_CAT_COAT}
        d={paw}
      />
    </RecordIcon>
  );
}

export function SettingsIcon(props: RecordIconProps) {
  const gear =
    "M10 2h4l.4 2.5q.6.2 1.2.5l2.1-1.5 2.8 2.8L19 8.4q.3.6.5 1.2L22 10v4l-2.5.4q-.2.6-.5 1.2l1.5 2.1-2.8 2.8-2.1-1.5q-.6.3-1.2.5L14 22h-4l-.4-2.5q-.6-.2-1.2-.5l-2.1 1.5-2.8-2.8L5 15.6q-.3-.6-.5-1.2L2 14v-4l2.5-.4q.2-.6.5-1.2L3.5 6.3l2.8-2.8L8.4 5q.6-.3 1.2-.5Z";

  return (
    <RecordIcon
      {...props}
      fills={
        // 中心の穴は塗らずにくり抜き、ダークテーマでも背景色が見えるようにする。
        <path
          fill="#d7c4e9"
          fillRule="evenodd"
          d={`${gear}M8.5 12a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0Z`}
        />
      }
    >
      <path d={gear} />
      <circle cx="12" cy="12" r="3.5" />
    </RecordIcon>
  );
}

export function NotificationSettingsIcon(props: RecordIconProps) {
  const bell =
    "M12 5.5a6.5 6.5 0 0 1 6.5 6.5v3.5q0 1.5 2.5 3V20H3v-1.5q2.5-1.5 2.5-3V12A6.5 6.5 0 0 1 12 5.5Z";

  return (
    <RecordIcon {...props} fills={<path fill="#f2d17b" d={bell} />}>
      <path
        className={styles.line}
        d="M10.5 5.5V4a1.5 1.5 0 0 1 3 0v1.5m-4 14.5a2.5 2.5 0 0 0 5 0"
      />
      <path d={bell} />
      <path d="M9 10.5a3 3 0 0 1 2-2" />
    </RecordIcon>
  );
}

export function FoodProductIcon(props: RecordIconProps) {
  const plate = "M2 14l2.5 4a3 3 0 0 0 2.5 1.5h10a3 3 0 0 0 2.5-1.5l2.5-4Z";
  const food =
    "M5 14c-1-2 0-4 2-4-.5-3 3-5 5-3 2-2 5 0 5 2 2 0 3 3 2 5q-7 2.5-14 0Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path fill="#e99a70" d={plate} />
          <ellipse fill="#fff4df" cx="12" cy="14" rx="10" ry="3" />
        </>
      }
    >
      <path d={plate} />
      <ellipse cx="12" cy="14" rx="10" ry="3" />
      <path className={styles.foregroundFill} fill="#c99a72" d={food} />
      <path d="M9 11h.01M13 9.5h.01M15.5 12.5h.01M11 13.5h.01" />
    </RecordIcon>
  );
}

export function FeedingPresetIcon(props: RecordIconProps) {
  const tray = "M4 15.5h16l2 3V21H2v-2.5Z";
  const rice = "M4 11c-1-1.5 0-3 1.5-3 0-3 4-3 4.5-.5 2-.5 3 2 1 3.5Z";
  const bowl = "M3 11h10l-1 3a3 3 0 0 1-3 2H7a3 3 0 0 1-3-2Z";
  const sideDish = "M15 10h6v3a3 3 0 0 1-6 0Z";

  return (
    <RecordIcon {...props} fills={<path fill="#d7c4e9" d={tray} />}>
      <path d={tray} />
      <path d="M2 18.5h20" />
      <path className={styles.foregroundFill} fill="#fff4df" d={rice} />
      <path className={styles.foregroundFill} fill="#e99a70" d={bowl} />
      <path className={styles.foregroundFill} fill="#b7d7ee" d={sideDish} />
      <ellipse
        className={styles.foregroundFill}
        fill="#b2d3aa"
        cx="18"
        cy="10"
        rx="3"
        ry="1.5"
      />
    </RecordIcon>
  );
}

/** メモのラベル（穴の開いた札） */
export function MemoLabelIcon(props: RecordIconProps) {
  const tag =
    "M2.5 5a2.5 2.5 0 0 1 2.5-2.5h6.5a2.5 2.5 0 0 1 1.77.73l7.5 7.5a2.5 2.5 0 0 1 0 3.54l-6.5 6.5a2.5 2.5 0 0 1-3.54 0l-7.5-7.5A2.5 2.5 0 0 1 2.5 11.5Z";

  return (
    <RecordIcon {...props} fills={<path fill="#f2d17b" d={tag} />}>
      <path d={tag} />
      <circle
        className={styles.foregroundFill}
        fill="#fff4df"
        cx="7.25"
        cy="7.25"
        r="1.75"
      />
      <path d="m11.5 15.5 4-4m-1.5 6 2-2" strokeWidth="1.25" />
    </RecordIcon>
  );
}

/** 記録の出力（表のファイルを書き出してダウンロードする） */
export function RecordExportIcon(props: RecordIconProps) {
  const sheet = "M6.5 2.5h8l4 4v15h-12Z";

  return (
    <RecordIcon {...props} fills={<path fill="#b2d3aa" d={sheet} />}>
      <path d={sheet} />
      <path d="M14.5 2.5v4h4" />
      <path d="M9.5 9h5" strokeWidth="1.25" />
      <path d="M12 12v6m-2.5-2.5L12 18l2.5-2.5" />
    </RecordIcon>
  );
}

export function ReleaseNotesIcon(props: RecordIconProps) {
  const book =
    "M2.5 4.5Q7.5 3 12 6q4.5-3 9.5-1.5V19Q16.5 17.5 12 20q-4.5-2.5-9.5-1Z";

  return (
    <RecordIcon {...props} fills={<path fill="#b7d7ee" d={book} />}>
      <path d={book} />
      <path d="M12 6v14" />
      <path
        d="m5.5 8.5 3 .5m-3 3 3 .5m-3 3 3 .5m7-7 3-.5m-3 4 3-.5m-3 4 3-.5"
        strokeWidth="1.25"
      />
    </RecordIcon>
  );
}

export function HelpIcon(props: RecordIconProps) {
  const bubble =
    "M12 2.5c5.25 0 9.5 3.75 9.5 8.5s-4.25 8.5-9.5 8.5q-1.75 0-3.25-.5L4 21.5l1.25-4.25Q2.5 14.75 2.5 11c0-4.75 4.25-8.5 9.5-8.5Z";

  return (
    <RecordIcon {...props} fills={<path fill="#b2d3aa" d={bubble} />}>
      <path d={bubble} />
      <path d="M9.75 8.75a2.25 2.25 0 1 1 3.25 2c-.75.4-1 .9-1 1.75" />
      <path d="M12 15.5h.01" strokeWidth="2" />
    </RecordIcon>
  );
}

export function AppearanceSettingsIcon(props: RecordIconProps) {
  const palette =
    "M12 2.5c-5.25 0-9.5 4-9.5 9.25C2.5 17.5 6.5 21.5 12 21.5h1.25c2 0 2.95-2.25 1.5-3.75-.75-.75-.25-2.25 1-2.25h1.75c2.5 0 4-1.75 4-4.25C21.5 6.5 17.25 2.5 12 2.5Z";
  const paints = [
    { cx: 6.5, cy: 10.5, color: "#e99a70" },
    { cx: 9.5, cy: 6.5, color: "#f2d17b" },
    { cx: 14.5, cy: 6.5, color: "#b7d7ee" },
    { cx: 7.5, cy: 15.5, color: "#b2d3aa" },
  ];

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path fill="#f5dfb7" d={palette} />
          {paints.map(({ cx, cy, color }) => (
            <circle key={color} fill={color} cx={cx} cy={cy} r="1.5" />
          ))}
        </>
      }
    >
      <path d={palette} />
      {paints.map(({ cx, cy, color }) => (
        <circle key={color} cx={cx} cy={cy} r="1.5" strokeWidth="1" />
      ))}
      <ellipse
        className={styles.foregroundFill}
        fill="#fff4df"
        cx="17"
        cy="11"
        rx="1.5"
        ry="1.75"
        transform="rotate(25 17 11)"
        strokeWidth="1.25"
      />
    </RecordIcon>
  );
}

export function HouseholdIcon(props: RecordIconProps) {
  const roof = "M2 11.5 12 3l10 8.5";
  const house = "M4.5 9.5V21h15V9.5L12 3.5Z";
  const door = "M10 21v-5a2 2 0 0 1 4 0v5";

  return (
    <RecordIcon {...props} fills={<path fill="#f5dfb7" d={house} />}>
      <path d={house} />
      <path d={roof} />
      <path className={styles.foregroundFill} fill="#e99a70" d={door} />
      <path d="M17 6V3.5h2v4" />
    </RecordIcon>
  );
}

export function AccountSettingsIcon(props: RecordIconProps) {
  const head = "M12 3.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z";
  const body = "M4 20.5c0-4 3.5-6.5 8-6.5s8 2.5 8 6.5Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path fill="#f5dfb7" d={head} />
          <path fill="#b7d7ee" d={body} />
        </>
      }
    >
      <path d={head} />
      <path d={body} />
    </RecordIcon>
  );
}

/** AI との接続（アンテナと耳のあるロボットの顔） */
export function AiConnectionIcon(props: RecordIconProps) {
  const head =
    "M7 8h10a3 3 0 0 1 3 3v6.5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path fill="#b7d7ee" d={head} />
          <circle fill="#f2d17b" cx="12" cy="4" r="1.5" />
        </>
      }
    >
      <path className={styles.line} d="M12 5.5V8" />
      <path className={styles.line} d="M4 12H2.5v3.5H4m16-3.5h1.5v3.5H20" />
      <path d={head} />
      <circle cx="12" cy="4" r="1.5" />
      <circle
        className={styles.foregroundFill}
        fill="#fff4df"
        cx="9"
        cy="13"
        r="1.5"
      />
      <circle
        className={styles.foregroundFill}
        fill="#fff4df"
        cx="15"
        cy="13"
        r="1.5"
      />
      <path d="M10 17h4" />
    </RecordIcon>
  );
}

export function ExternalConnectionIcon(props: RecordIconProps) {
  const plug = "M5.5 8h13v2.5a6.5 6.5 0 0 1-13 0Z";

  return (
    <RecordIcon {...props} fills={<path fill="#b7d7ee" d={plug} />}>
      <path d={plug} />
      <path className={styles.line} d="M9 8V3m6 5V3" />
      <path className={styles.line} d="M12 17v4.5" />
    </RecordIcon>
  );
}

export function ApiTokenIcon(props: RecordIconProps) {
  // 横向きに描いた鍵（持ち手の中心が原点）を、斜めにして置く
  const key = "M4.95-1.6H15.6V4.7h-2.9V3.2H9.9V1.6H4.95a5.2 5.2 0 1 1 0-3.2Z";
  const transform = "translate(7.6 16.4) rotate(-45)";

  return (
    <RecordIcon
      {...props}
      fills={<path fill="#f2d17b" d={key} transform={transform} />}
    >
      <g transform={transform}>
        <path d={key} />
        <path d="M-2 0h.01" strokeWidth="2" />
      </g>
    </RecordIcon>
  );
}

export function CalendarFeedIcon(props: RecordIconProps) {
  const page =
    "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z";
  const header = "M5 5h14a2 2 0 0 1 2 2v3H3V7a2 2 0 0 1 2-2Z";

  return (
    <RecordIcon
      {...props}
      fills={
        <>
          <path fill="#fff4df" d={page} />
          <path fill="#f4b0a3" d={header} />
        </>
      }
    >
      <path d={page} />
      <path d="M3 10h18" />
      {/* 綴じ具は上の端から背景にはみ出す */}
      <path className={styles.line} d="M8 3v4m8-4v4" />
      <path
        d="M7.5 14h.01m4.5 0h.01m4.5 0h.01m-9 3.5h.01m4.5 0h.01"
        strokeWidth="2"
      />
    </RecordIcon>
  );
}

export function InquiryIcon(props: RecordIconProps) {
  const envelope =
    "M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5Z";

  return (
    <RecordIcon {...props} fills={<path fill="#f2d17b" d={envelope} />}>
      <path d={envelope} />
      <path d="m3.5 6.5 8.5 6.25 8.5-6.25" />
    </RecordIcon>
  );
}

/** 利用規約（決まりを書いた紙と、同意したことを表す丸い印） */
export function TermsIcon(props: RecordIconProps) {
  const paper =
    "M7 2.5h10A1.5 1.5 0 0 1 18.5 4v16a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 20V4A1.5 1.5 0 0 1 7 2.5Z";
  const seal = "M17.5 16.5a2.75 2.75 0 1 1-5.5 0 2.75 2.75 0 0 1 5.5 0Z";

  return (
    <RecordIcon {...props} fills={<path fill="#d7c4e9" d={paper} />}>
      <path d={paper} />
      <path d="M8.5 7h7m-7 3h7m-7 3h2.5" strokeWidth="1.25" />
      {/* 印は紙の上に不透明で描き、単色表示でも紙の塗りと見分けられるようにする。 */}
      <path className={styles.foregroundFill} fill="#f2d17b" d={seal} />
      <path d={seal} />
      <path d="m13.5 16.5 1 1 1.75-1.75" />
    </RecordIcon>
  );
}

/** プライバシーポリシー（個人情報を守る盾と鍵穴） */
export function PrivacyIcon(props: RecordIconProps) {
  const shield =
    "M12 2.5 19.5 5.5v6c0 4.75-3.25 8.5-7.5 10-4.25-1.5-7.5-5.25-7.5-10v-6Z";
  // 丸と、下に広がる台形をつないだ鍵穴。輪郭と同じ色で塗りつぶす
  const keyhole =
    "M12 7.75a2.25 2.25 0 0 0-1.1 4.21L10.5 15.5h3l-.4-3.54a2.25 2.25 0 0 0-1.1-4.21Z";

  return (
    <RecordIcon {...props} fills={<path fill="#b2d3aa" d={shield} />}>
      <path d={shield} />
      <path className={styles.outlineFill} stroke="none" d={keyhole} />
    </RecordIcon>
  );
}

export function AddToHomeScreenIcon(props: RecordIconProps) {
  const phone =
    "M8.5 2h7A2.5 2.5 0 0 1 18 4.5v15a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 19.5v-15A2.5 2.5 0 0 1 8.5 2Z";

  return (
    <RecordIcon {...props} fills={<path fill="#b7d7ee" d={phone} />}>
      <path d={phone} />
      <path d="M11 19h2" />
      <path d="M12 7.5v6m-3-3h6" />
    </RecordIcon>
  );
}

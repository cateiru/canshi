import { type CSSProperties, Fragment } from "react";
import { Text } from "react-email";

type MultilineTextProps = {
  /** 表示する文。改行は、そのまま改行として表示する */
  children: string;
  style?: CSSProperties;
};

/**
 * 改行を含む文を 1 つの段落にする。`white-space: pre-line` に対応しないメールアプリ（Windows の Outlook など）
 * でも改行されるよう、`<br>` でつなぐ
 */
export function MultilineText({ children, style }: MultilineTextProps) {
  const lines = children.split(/\r\n|\r|\n/);
  return (
    <Text style={style}>
      {lines.map((line, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 並べ替えない固定の行の並び
        <Fragment key={index}>
          {index > 0 && <br />}
          {line}
        </Fragment>
      ))}
    </Text>
  );
}

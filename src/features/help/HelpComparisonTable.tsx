import type { ReactNode } from "react";
import { TbCircle, TbTriangle, TbX } from "react-icons/tb";
import { Table } from "@/components/ui";
import styles from "./HelpComparisonTable.module.css";

/** できるか。`partial` は、できるが制限があるもの（△）。何が制限されるかを補足に書く */
type HelpComparisonAvailability = boolean | "partial";

/** 星取り表の 1 つのセル。できるか（○・△・×）と、補足の短い説明 */
export type HelpComparisonCell = {
  available: HelpComparisonAvailability;
  note?: ReactNode;
};

export type HelpComparisonRow = {
  /** 比べる項目の名前（行の見出し） */
  label: string;
  /** `columns` と同じ順の、各列のセル */
  cells: HelpComparisonCell[];
};

type HelpComparisonTableProps = {
  /** 表の名前。スクリーンリーダー向けの caption にする */
  caption: string;
  /** 比べるもの（列の見出し） */
  columns: string[];
  rows: HelpComparisonRow[];
};

/**
 * ヘルプの本文で、いくつかのもの（記録方法など）でできることを ○・△・× で比べる星取り表。
 * 記号はスクリーンリーダーでは「できる」「一部できる」「できない」と読み上げさせる
 */
export function HelpComparisonTable({
  caption,
  columns,
  rows,
}: HelpComparisonTableProps) {
  return (
    <Table className={styles.table}>
      <caption className={styles.visuallyHidden}>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">
            <span className={styles.visuallyHidden}>項目</span>
          </th>
          {columns.map((column) => (
            <th key={column} scope="col" className={styles.column}>
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row" className={styles.label}>
              {row.label}
            </th>
            {row.cells.map((cell, index) => (
              <td
                // 列の順は columns で決まり、並び替えない
                // biome-ignore lint/suspicious/noArrayIndexKey: 列の位置がそのままキーになる
                key={index}
                className={styles.cell}
              >
                <HelpComparisonMark available={cell.available} />
                {cell.note ? (
                  <span className={styles.note}>{cell.note}</span>
                ) : null}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

const MARKS = {
  available: { Icon: TbCircle, label: "できる" },
  partial: { Icon: TbTriangle, label: "一部できる" },
  unavailable: { Icon: TbX, label: "できない" },
};

function HelpComparisonMark({
  available,
}: {
  available: HelpComparisonAvailability;
}) {
  const kind =
    available === "partial"
      ? "partial"
      : available
        ? "available"
        : "unavailable";
  const { Icon, label } = MARKS[kind];
  return (
    <span className={styles[kind]} role="img" aria-label={label}>
      <Icon aria-hidden="true" size={20} />
    </span>
  );
}

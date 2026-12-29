import type { SelectOption } from "@canshi/shared/ui";

/**
 * 関連する記録を選ぶ欄の選択肢。日々増える記録は新しい順に 100 件までしか一度に読めないため、
 * 選んである記録（`selected`）がそれより古いときは、最後に足して選べるようにする
 */
export function relatedRecordOptions<Node extends { id: string }>(
  { edges }: { edges: { node: Node }[] },
  selected: Node | null | undefined,
  toLabel: (record: Node) => string,
): SelectOption[] {
  const records = edges.map(({ node }) => node);
  if (selected && !records.some(({ id }) => id === selected.id)) {
    records.push(selected);
  }
  return [
    { value: "", label: "関連付けない" },
    ...records.map((record) => ({
      value: record.id,
      label: toLabel(record),
    })),
  ];
}

/**
 * フォームの商品の行（`items.0.foodProductId` など）を、並び順に読み取る。フォームは選択中の記録方法の
 * 入力欄だけを送るため、送られなかった項目は null になる。どの項目を使うかは、スキーマの `mode` による判別に任せる
 */
export function readFormItems<Name extends string>(
  formData: FormData,
  names: readonly Name[],
) {
  const indices = new Set<number>();
  for (const key of formData.keys()) {
    const match = key.match(/^items\.(\d+)\./);
    if (match) {
      indices.add(Number(match[1]));
    }
  }
  return [...indices]
    .sort((a, b) => a - b)
    .map(
      (index) =>
        Object.fromEntries(
          names.map((name) => [name, formData.get(`items.${index}.${name}`)]),
        ) as Record<Name, FormDataEntryValue | null>,
    );
}

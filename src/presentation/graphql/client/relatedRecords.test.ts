import { expect, it } from "vitest";
import { relatedRecordOptions } from "./relatedRecords";

const visits = {
  edges: [
    { node: { id: "new", name: "健康診断" } },
    { node: { id: "old", name: "ワクチン" } },
  ],
};
const toLabel = ({ name }: { name: string }) => name;

it("関連付けない選択肢の後に、読んだ記録を並べる", () => {
  const options = [
    { value: "", label: "関連付けない" },
    { value: "new", label: "健康診断" },
    { value: "old", label: "ワクチン" },
  ];

  expect(relatedRecordOptions(visits, null, toLabel)).toEqual(options);
  expect(
    relatedRecordOptions(visits, { id: "old", name: "ワクチン" }, toLabel),
  ).toEqual(options);
});

it("選んである記録が、読んだものより古いときは最後に足す", () => {
  const options = relatedRecordOptions(
    visits,
    { id: "oldest", name: "はじめての通院" },
    toLabel,
  );

  expect(options.at(-1)).toEqual({ value: "oldest", label: "はじめての通院" });
});

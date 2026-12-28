import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatsPageQuery } from "./cats.generated";
import { TopPage } from "./TopPage";

const replace = vi.hoisted(() => vi.fn());
vi.mock("@/features/navigation/router", () => ({
  useRouter: () => ({ replace }),
}));

const query = vi.hoisted(() => ({ households: [] as unknown[] }));
vi.mock("@/features/graphql/presentation/client/useGraphqlQuery", () => ({
  useGraphqlQuery: () => ({ status: "success", data: query }),
}));

/** 家ごとの猫の ID を、読んだことにする */
function setHouseholds(...catIds: string[][]) {
  query.households = catIds.map((ids, index) => ({
    id: `household-${index}`,
    cats: ids.map((id) => ({ id })),
  })) as CatsPageQuery["households"];
}

describe("TopPage", () => {
  beforeEach(() => replace.mockClear());

  it.each([
    ["家がなければ、ねこ一覧へ移る", [], "/cats"],
    ["猫がいなければ、ねこ一覧へ移る", [[]], "/cats"],
    ["猫が 1 匹だけなら、その猫の詳細へ移る", [[], ["cat-1"]], "/cats/cat-1"],
    [
      "別の家の猫も合わせて 2 匹以上なら、ねこ一覧へ移る",
      [["cat-1"], ["cat-2"]],
      "/cats",
    ],
  ])("%s", (_name, catIds, path) => {
    setHouseholds(...catIds);

    render(<TopPage />);

    expect(replace.mock.calls).toEqual([[path, { isAnimated: false }]]);
    // 移り終わるまでは、読み込み中のままにする
    expect(screen.getByRole("status")).toHaveTextContent("読み込んでいます");
  });
});

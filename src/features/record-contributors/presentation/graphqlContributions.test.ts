import { expect, it } from "vitest";
import { toRecordContributions } from "./graphqlContributions";

it("GraphQL で読んだ作成者と履歴を、画面の部品が受け取る値に戻す", () => {
  const empty = {
    iconMediaAssetId: null,
    clientName: null,
    app: null,
    tokenName: null,
  };

  expect(
    toRecordContributions({
      contributors: [
        { ...empty, kind: "USER", userName: "人", iconMediaAssetId: "icon" },
        {
          ...empty,
          kind: "AI",
          userName: "人",
          clientName: "Claude",
          app: "CLAUDE",
        },
        { ...empty, kind: "AI", userName: "人" },
        { ...empty, kind: "API", userName: "人", tokenName: "集計" },
      ],
      history: [
        {
          action: "CREATE",
          contributorIndex: 0,
          changedAt: "2026-12-24T03:04:05.000Z",
        },
      ],
    }),
  ).toEqual({
    contributors: [
      { kind: "user", userName: "人", iconMediaAssetId: "icon" },
      { kind: "ai", userName: "人", clientName: "Claude", app: "claude" },
      { kind: "ai", userName: "人", clientName: null, app: null },
      { kind: "api", userName: "人", tokenName: "集計" },
    ],
    history: [
      {
        action: "create",
        contributorIndex: 0,
        changedAt: new Date("2026-12-24T03:04:05.000Z"),
      },
    ],
  });
});

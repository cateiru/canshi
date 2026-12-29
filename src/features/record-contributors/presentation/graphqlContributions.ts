import type { RecordContributions } from "@/domain/record-contributors/contributor";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import type { RecordContributionsFieldsFragment } from "./recordContributions.generated";

/** GraphQL で読んだ値を、画面の部品が受け取る形にする */
export function toRecordContributions({
  contributors,
  history,
}: RecordContributionsFieldsFragment): RecordContributions {
  return {
    contributors: contributors.map(
      ({ kind, userName, iconMediaAssetId, clientName, app, tokenName }) => {
        if (kind === "USER") {
          return { kind: "user", userName, iconMediaAssetId };
        }
        return kind === "AI"
          ? {
              kind: "ai",
              userName,
              clientName,
              app: app && fromGraphqlEnum(app),
            }
          : { kind: "api", userName, tokenName };
      },
    ),
    history: history.map(({ action, changedAt, ...entry }) => ({
      ...entry,
      action: fromGraphqlEnum(action),
      changedAt: new Date(changedAt),
    })),
  };
}

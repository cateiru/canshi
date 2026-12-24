import type { RecordContributions } from "../domain/contributor";
import type { RecordContributionsFieldsFragment } from "./recordContributions.generated";

/** GraphQL で読んだ値を、画面の部品が受け取る形にする */
export function toRecordContributions({
  contributors,
  history,
}: RecordContributionsFieldsFragment): RecordContributions {
  return {
    contributors: contributors.map(
      ({ kind, userName, iconMediaAssetId, clientName, app, tokenName }) => {
        if (kind === "user") {
          return { kind, userName, iconMediaAssetId };
        }
        return kind === "ai"
          ? { kind, userName, clientName, app }
          : { kind, userName, tokenName };
      },
    ),
    history: history.map(({ changedAt, ...entry }) => ({
      ...entry,
      changedAt: new Date(changedAt),
    })),
  };
}

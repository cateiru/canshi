import type { Page } from "@playwright/test";
import {
  type AccessPermissions,
  buildPermissionTree,
  DEFAULT_PERMISSIONS,
} from "../../src/features/external-access/domain/permissionRules";
import type { McpConsent } from "../../src/features/mcp/presentation/consent";
import { OAUTH_CONSENT_PATH } from "../../src/features/mcp/presentation/paths";

/**
 * MCP の同意画面を開く。画面に表示する内容は、Worker（`src/features/mcp/presentation/authorize.ts`）が認可
 * リクエストを検証して返す。E2E・VRT は Worker を通らない `next dev` に対して実行するため、ここで代わりに返す
 */
export async function openMcpConsentPage(
  page: Page,
  {
    householdName,
    catNames,
    permissions = DEFAULT_PERMISSIONS,
  }: {
    householdName: string;
    catNames: string[];
    /** 前に許可した範囲。家の ID は `house`、ねこの ID は `cat-0` から始まる番号 */
    permissions?: AccessPermissions;
  },
) {
  const consent: McpConsent = {
    clientName: "ChatGPT",
    redirectUri: "https://chatgpt.com/connector/oauth/callback",
    userName: "たろう",
    permissionTree: {
      households: buildPermissionTree(
        permissions,
        [{ id: "house", name: householdName }],
        catNames.map((name, index) => ({
          id: `cat-${index}`,
          name,
          householdId: "house",
          memorialDate: null,
        })),
      ),
      catalogOperations: null,
    },
  };
  await page.route(
    (url) => url.pathname === OAUTH_CONSENT_PATH,
    (route) => route.fulfill({ json: consent }),
  );
  await page.goto(
    `/oauth/authorize?${new URLSearchParams({
      response_type: "code",
      client_id: "client",
      redirect_uri: consent.redirectUri,
      state: "state",
    })}`,
  );
}

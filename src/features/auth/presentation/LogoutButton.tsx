"use client";

import { Button } from "@/components/ui";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { LogoutDocument } from "./account.generated";
import { useLogout } from "./useLogout";

/** この端末からログアウトするボタン */
export function LogoutButton() {
  const logout = useGraphqlMutation(LogoutDocument);
  const { isPending, handleSubmit } = useLogout(
    async () => (await logout({})).logout,
  );

  return (
    <form onSubmit={handleSubmit}>
      <Button type="submit" variant="primary" isDisabled={isPending}>
        ログアウト
      </Button>
    </form>
  );
}

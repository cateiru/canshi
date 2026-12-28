import { requireSession } from "@/features/auth/presentation/requireSession";
import { getMediaAssetById } from "@/features/media/infrastructure/queries";
import { serveThumbnail } from "@/features/media/infrastructure/serve";
import type { ServerApp } from "@/server/types";
import { getHouseholdInvitationPreview } from "../application/invitations";

export function defineHouseholdRoutes(app: ServerApp) {
  // 招待のページに表示する、招待した人のアイコン画像（サムネイル）の配信。ユーザーのアイコンは同じ家のメンバーにしか
  // 見せない（`/media/<id>`）が、招待された人はまだ家に参加していないため、まだ使える招待の URL を持っていることを確かめて見せる
  app.get("/invitations/:token/inviter-icon", requireSession, async (c) => {
    const preview = await getHouseholdInvitationPreview(
      c.req.param("token"),
      c.get("user").id,
      c.env.DB,
    );
    const assetId =
      preview.status === "valid" ? preview.createdByIconMediaAssetId : null;
    const asset = assetId ? await getMediaAssetById(assetId, c.env.DB) : null;
    if (!asset) {
      return c.text("Not Found", 404);
    }
    const response = await serveThumbnail(c.req.raw, asset, c.env);
    // 招待の URL にはトークンが含まれるため、ほかのページへ URL を送らない
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  });
}

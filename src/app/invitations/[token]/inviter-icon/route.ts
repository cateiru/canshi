import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getRequestUser } from "@/features/auth/presentation/session";
import { getHouseholdInvitationPreview } from "@/features/households/application/invitations";
import { getMediaAssetById } from "@/features/media/infrastructure/queries";
import { serveThumbnail } from "@/features/media/infrastructure/serve";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ token: string }>;
};

/**
 * 招待のページに表示する、招待した人のアイコン画像（サムネイル）の配信。
 * ユーザーのアイコンは同じ家のメンバーにしか見せない（`/media/<id>`）が、招待された人は
 * まだ家に参加していないため、まだ使える招待の URL を持っていることを確かめて見せる
 */
export async function GET(request: Request, { params }: RouteContext) {
  const { env } = getCloudflareContext();
  const user = await getRequestUser(request, env.DB);
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }
  const { token } = await params;
  const preview = await getHouseholdInvitationPreview(token, user.id, env.DB);
  const assetId =
    preview.status === "valid" ? preview.createdByIconMediaAssetId : null;
  const asset = assetId ? await getMediaAssetById(assetId, env.DB) : null;
  if (!asset) {
    return new Response("Not Found", { status: 404 });
  }
  const response = await serveThumbnail(request, asset, env);
  // 招待の URL にはトークンが含まれるため、ほかのページへ URL を送らない
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getRequestUser } from "@/features/auth/presentation/session";
import { canAccessMediaAsset } from "@/features/media/application/access";
import { getMediaAssetById } from "@/features/media/infrastructure/queries";
import { serveR2Object } from "@/features/media/infrastructure/serve";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ assetId: string }>;
};

/** 元データの配信 */
export async function GET(request: Request, { params }: RouteContext) {
  const { env } = getCloudflareContext();
  const user = await getRequestUser(request, env.DB);
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }
  const { assetId } = await params;
  const asset = await getMediaAssetById(assetId, env.DB);
  // 別の家の猫のメディアは存在を明かさないよう 404 にする
  if (!asset || !(await canAccessMediaAsset(user.id, asset, env.DB))) {
    return new Response("Not Found", { status: 404 });
  }
  return serveR2Object(request, asset.objectKey, asset.mimeType, env);
}

import { recordExportFileName } from "@/domain/record-exports/recordExport";
import { requireSession } from "@/features/auth/presentation/requireSession";
import { getHouseholdForUser } from "@/infrastructure/households/queries";
import { getRecordExport } from "@/infrastructure/record-exports/queries";
import { getRecordExportObject } from "@/infrastructure/record-exports/storage";
import type { ServerApp } from "@/server/types";

export function defineRecordExportRoutes(app: ServerApp) {
  // 出力した zip をダウンロードする。家のメンバーなら誰でもダウンロードできる
  app.get(
    "/api/households/:householdId/record-exports/:recordExportId/download",
    requireSession,
    async (c) => {
      const { householdId, recordExportId } = c.req.param();
      const notFound = () => c.text("Not Found", 404);
      // 所属していない家の出力・作り終えていない出力は、存在を明かさないよう 404 にする
      if (
        !(await getHouseholdForUser(c.get("user").id, householdId, c.env.DB))
      ) {
        return notFound();
      }
      const recordExport = await getRecordExport(
        householdId,
        recordExportId,
        c.env.DB,
      );
      if (recordExport?.status !== "completed" || !recordExport.objectKey) {
        return notFound();
      }
      const object = await getRecordExportObject(recordExport.objectKey, c.env);
      if (!object) {
        return notFound();
      }
      return new Response(object.body, {
        headers: {
          "Content-Type": "application/zip",
          "Content-Length": String(object.size),
          "Content-Disposition": `attachment; filename="${recordExportFileName(recordExport.createdAt)}"`,
          // 家のメンバーごとに見られる出力が違うため、共有キャッシュには載せない
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    },
  );
}

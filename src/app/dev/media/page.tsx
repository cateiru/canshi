"use client";

import { useState } from "react";
import { Alert, Button, Card, FormField } from "@/components/ui";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { DEV_MEDIA_RECORD_TYPE } from "@/features/media/domain/recordTypes";
import type { MediaAssetView } from "@/features/media/domain/view";
import { DeleteMediaAssetDocument } from "@/features/media/presentation/mediaAsset.generated";
import { uploadMedia } from "@/features/media/presentation/upload";
import styles from "./page.module.css";

type UploadLog = {
  key: string;
  fileName: string;
  asset?: MediaAssetView;
  error?: string;
};

/**
 * メディアアップロード基盤の動作確認用ページ。
 * 記録に紐付けずに R2 へのアップロード・配信・削除を試せる。本番では表示しない（`src/app/dev/layout.tsx`）
 */
export default function MediaDevPage() {
  const [recordId, setRecordId] = useState<string>(() => crypto.randomUUID());
  const [logs, setLogs] = useState<UploadLog[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const deleteMediaAsset = useGraphqlMutation(DeleteMediaAssetDocument);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) {
      return;
    }
    setIsUploading(true);
    for (const file of Array.from(files)) {
      const key = crypto.randomUUID();
      try {
        const asset = await uploadMedia({
          file,
          recordType: DEV_MEDIA_RECORD_TYPE,
          recordId,
        });
        setLogs((current) => [{ key, fileName: file.name, asset }, ...current]);
      } catch (error) {
        setLogs((current) => [
          {
            key,
            fileName: file.name,
            error: error instanceof Error ? error.message : String(error),
          },
          ...current,
        ]);
      }
    }
    setIsUploading(false);
  };

  const handleDelete = async (log: UploadLog) => {
    if (!log.asset) {
      return;
    }
    try {
      await deleteMediaAsset({ id: log.asset.id });
    } catch (error) {
      setLogs((current) =>
        current.map((item) =>
          item.key === log.key ? { ...item, error: String(error) } : item,
        ),
      );
      return;
    }
    setLogs((current) => current.filter((item) => item.key !== log.key));
  };

  return (
    <main className={styles.main}>
      <h1>メディアアップロード確認</h1>
      <p>
        開発時のみ表示される、R2 へのアップロード・配信・削除の確認用ページ。
        記録種別 <code>{DEV_MEDIA_RECORD_TYPE}</code>{" "}
        として保存するため、実在する記録には紐付かない。
      </p>

      <Card title="アップロード">
        <div className={styles.form}>
          <FormField
            name="recordId"
            label="記録 ID（オブジェクトキーのプレフィックス）"
            value={recordId}
            onChange={setRecordId}
          />
          <label className={styles.fileLabel}>
            <span>ファイル（画像・動画、複数可）</span>
            <input
              type="file"
              multiple
              accept="image/*,video/*"
              disabled={isUploading}
              onChange={(event) => {
                void handleFiles(event.target.files);
                event.target.value = "";
              }}
            />
          </label>
          {isUploading ? <p>アップロード中...</p> : null}
        </div>
      </Card>

      <section className={styles.results}>
        {logs.map((log) => (
          <Card key={log.key} title={log.fileName}>
            {log.error ? <Alert color="error">{log.error}</Alert> : null}
            {log.asset ? (
              <div className={styles.result}>
                <a href={log.asset.url} target="_blank" rel="noreferrer">
                  <img
                    src={log.asset.thumbnailUrl}
                    alt={log.fileName}
                    className={styles.thumbnail}
                    width={log.asset.width ?? undefined}
                    height={log.asset.height ?? undefined}
                  />
                </a>
                <pre className={styles.json}>
                  {JSON.stringify(log.asset, null, 2)}
                </pre>
                <div>
                  <Button variant="danger" onPress={() => handleDelete(log)}>
                    削除する
                  </Button>
                </div>
              </div>
            ) : null}
          </Card>
        ))}
      </section>
    </main>
  );
}

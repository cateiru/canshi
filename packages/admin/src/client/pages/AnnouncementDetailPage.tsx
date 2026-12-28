import { Alert } from "@canshi/shared/ui";
import { useParams, useSearchParams } from "react-router";
import type { AnnouncementResponse } from "../../api/types";
import { ApiError } from "../api";
import { DetailFacts, DetailSection } from "../components/DetailSection";
import { Loadable } from "../components/Loadable";
import { Page } from "../components/Page";
import { channelLabel, formatDateTime } from "../format";
import { ANNOUNCEMENTS_PATH, announcementPath } from "../paths";
import { useApi } from "../useApi";
import styles from "./AnnouncementDetailPage.module.css";
import { NotFoundPage } from "./NotFoundPage";

/** 送ったお知らせの内容。送った後に変える・取り消す操作は持たない。送った結果は URL のクエリ `sent` で表示する */
export function AnnouncementDetailPage() {
  const { state, reload } = useApi<AnnouncementResponse>(
    announcementPath(useParams().announcementId ?? ""),
  );
  const [searchParams] = useSearchParams();

  if (
    state.status === "error" &&
    state.error instanceof ApiError &&
    state.error.status === 404
  ) {
    return (
      <NotFoundPage message="お知らせが見つかりませんでした。ID が正しいか確かめてください。" />
    );
  }

  return (
    <Page
      title="お知らせの詳細"
      breadcrumb={[
        { label: "お知らせ", href: ANNOUNCEMENTS_PATH },
        { label: "詳細" },
      ]}
    >
      <Loadable state={state} reload={reload}>
        {({ announcement }) => (
          <>
            {searchParams.get("sent") ? (
              <Alert color="success" role="status">
                お知らせを、すべてのユーザーの通知センターに送りました。
                {announcement.sendsPush || announcement.sendsEmail
                  ? `${[
                      announcement.sendsPush ? "プッシュ通知" : null,
                      announcement.sendsEmail ? "メール" : null,
                    ]
                      .filter(Boolean)
                      .join("・")}は、次の定期送信（15分ごと）で送ります。`
                  : null}
              </Alert>
            ) : null}
            <DetailSection title="基本情報">
              <DetailFacts>
                <dt>ID</dt>
                <dd>
                  <code>{announcement.id}</code>
                </dd>
                <dt>プッシュ通知</dt>
                <dd>{channelLabel(announcement.sendsPush)}</dd>
                <dt>メール</dt>
                <dd>{channelLabel(announcement.sendsEmail)}</dd>
                <dt>送った日時</dt>
                <dd>{formatDateTime(announcement.createdAt)}</dd>
              </DetailFacts>
            </DetailSection>
            <DetailSection title={announcement.title}>
              <p className={styles.body}>{announcement.body}</p>
            </DetailSection>
          </>
        )}
      </Loadable>
    </Page>
  );
}

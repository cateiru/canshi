import { ButtonLink, Table } from "@canshi/shared/ui";
import { TbPlus } from "react-icons/tb";
import type { AnnouncementsResponse } from "../../api/types";
import { ANNOUNCEMENT_LIST_LIMIT } from "../../models";
import common from "../common.module.css";
import { Loadable } from "../components/Loadable";
import { Page } from "../components/Page";
import { channelLabel, formatDateTime } from "../format";
import { ANNOUNCEMENTS_PATH, announcementPath } from "../paths";
import { RouterLink } from "../RouterLink";
import { useApi } from "../useApi";
import table from "./table.module.css";

/** 運営からのお知らせの一覧。送る操作は「お知らせを送る」のページで行う */
export function AnnouncementsPage() {
  const { state, reload } = useApi<AnnouncementsResponse>(ANNOUNCEMENTS_PATH);

  return (
    <Page
      title="お知らせ"
      actions={
        <ButtonLink
          href={`${ANNOUNCEMENTS_PATH}/new`}
          variant="primary"
          leftIcon={TbPlus}
          linkComponent={RouterLink}
        >
          お知らせを送る
        </ButtonLink>
      }
    >
      <p className={common.lead}>
        すべてのユーザーの通知センターに送ったお知らせです。送った日時の新しい順に、
        {ANNOUNCEMENT_LIST_LIMIT}件まで表示します。
      </p>
      <Loadable state={state} reload={reload}>
        {({ announcements }) =>
          announcements.length === 0 ? (
            <p className={common.empty}>送ったお知らせはありません。</p>
          ) : (
            <Table aria-label="送ったお知らせ">
              <thead>
                <tr>
                  <th scope="col">タイトル</th>
                  <th scope="col">プッシュ通知</th>
                  <th scope="col">メール</th>
                  <th scope="col">送った日時</th>
                </tr>
              </thead>
              <tbody>
                {announcements.map((announcement) => (
                  <tr key={announcement.id}>
                    <th scope="row" className={table.textColumn}>
                      <RouterLink
                        href={announcementPath(announcement.id)}
                        className={common.link}
                      >
                        {announcement.title}
                      </RouterLink>
                    </th>
                    <td className={common.nowrap}>
                      {channelLabel(announcement.sendsPush)}
                    </td>
                    <td className={common.nowrap}>
                      {channelLabel(announcement.sendsEmail)}
                    </td>
                    <td className={common.nowrap}>
                      {formatDateTime(announcement.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        }
      </Loadable>
    </Page>
  );
}

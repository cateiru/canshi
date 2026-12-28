import { Heading, Table } from "@canshi/shared/ui";
import type { InquiriesResponse, InquirySummaryJson } from "../../api/types";
import {
  CLOSED_INQUIRY_LIST_LIMIT,
  INQUIRY_CLOSED_BY_LABEL,
  inquiryStatusLabel,
  REPLIED_INQUIRY_LIST_LIMIT,
} from "../../models";
import common from "../common.module.css";
import { Loadable } from "../components/Loadable";
import { Page } from "../components/Page";
import { formatDateTime } from "../format";
import { inquiryPath, userPath } from "../paths";
import { RouterLink } from "../RouterLink";
import { useApi } from "../useApi";
import styles from "./InquiriesPage.module.css";
import table from "./table.module.css";

/**
 * お問い合わせの表。解決済み・クローズにしたもの（`closed`）は、最後のメッセージの日時の代わりに
 * 状態と、終えた日時・終えた側を出す
 */
function InquiryTable(props: {
  caption: string;
  inquiries: InquirySummaryJson[];
  closed?: boolean;
}) {
  return (
    <Table aria-label={props.caption}>
      <thead>
        <tr>
          <th scope="col">内容</th>
          <th scope="col">お問い合わせたユーザー</th>
          {props.closed ? (
            <>
              <th scope="col">状態</th>
              <th scope="col">終えた日時</th>
            </>
          ) : (
            <th scope="col">最後のメッセージの日時</th>
          )}
        </tr>
      </thead>
      <tbody>
        {props.inquiries.map((inquiry) => (
          <tr key={inquiry.id}>
            <th scope="row" className={table.textColumn}>
              <RouterLink
                href={inquiryPath(inquiry.id)}
                className={`${common.link} ${styles.summary}`}
              >
                {inquiry.summary}
              </RouterLink>
            </th>
            <td className={table.textColumn}>
              <RouterLink
                href={userPath(inquiry.userId)}
                className={common.link}
              >
                {inquiry.userName}
              </RouterLink>
            </td>
            {props.closed ? (
              <>
                <td className={common.nowrap}>{inquiryStatusLabel(inquiry)}</td>
                <td className={common.nowrap}>
                  {inquiry.closedAt ? formatDateTime(inquiry.closedAt) : null}
                  {inquiry.closedBy ? (
                    <span className={common.sub}>
                      {INQUIRY_CLOSED_BY_LABEL[inquiry.closedBy]}が終えた
                    </span>
                  ) : null}
                </td>
              </>
            ) : (
              <td className={common.nowrap}>
                {formatDateTime(inquiry.lastMessageAt)}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

/**
 * お問い合わせの一覧。やりとりを続けているもの（返信待ち・返信済み）と、解決済み・クローズにしたものに
 * 分ける。返信・終える操作は、内容から開く詳細ページで行う
 */
export function InquiriesPage() {
  const { state, reload } = useApi<InquiriesResponse>("/inquiries");

  return (
    <Page title="お問い合わせ">
      <p className={common.lead}>
        ログイン中のユーザーがメインアプリから送ったお問い合わせです。内容から詳細を開いて返信してください。返信すると、お問い合わせたユーザーに通知が届きます。対応が終わったら、詳細から解決済み・クローズにしてください。
      </p>
      <Loadable state={state} reload={reload}>
        {({ awaiting, replied, closed }) => (
          <>
            <Heading level={3}>返信を待っているお問い合わせ</Heading>
            {awaiting.length === 0 ? (
              <p className={common.empty}>
                返信を待っているお問い合わせはありません。
              </p>
            ) : (
              <InquiryTable
                caption="返信を待っているお問い合わせ"
                inquiries={awaiting}
              />
            )}
            <Heading level={3}>返信したお問い合わせ</Heading>
            {replied.length === 0 ? (
              <p className={common.empty}>返信したお問い合わせはありません。</p>
            ) : (
              <>
                <p className={common.lead}>
                  最後のメッセージの新しい順に、{REPLIED_INQUIRY_LIST_LIMIT}
                  件まで表示します。
                </p>
                <InquiryTable
                  caption="返信したお問い合わせ"
                  inquiries={replied}
                />
              </>
            )}
            <Heading level={3}>解決済み・クローズにしたお問い合わせ</Heading>
            {closed.length === 0 ? (
              <p className={common.empty}>
                解決済み・クローズにしたお問い合わせはありません。
              </p>
            ) : (
              <>
                <p className={common.lead}>
                  終えた日時の新しい順に、{CLOSED_INQUIRY_LIST_LIMIT}
                  件まで表示します。
                </p>
                <InquiryTable
                  caption="解決済み・クローズにしたお問い合わせ"
                  inquiries={closed}
                  closed
                />
              </>
            )}
          </>
        )}
      </Loadable>
    </Page>
  );
}

import { Alert, Button, RecordCard, Textarea } from "@canshi/shared/ui";
import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import type {
  InquiryDetailJson,
  InquiryDetailResponse,
  ReplyToInquiryRequest,
  ReplyToInquiryResponse,
} from "../../api/types";
import { inquiryReplyBodyError } from "../../inquiries/reply";
import { INQUIRY_MESSAGE_MAX_LENGTH } from "../../models";
import { ApiError, sendJson } from "../api";
import common from "../common.module.css";
import { DetailFacts, DetailSection } from "../components/DetailSection";
import { Loadable } from "../components/Loadable";
import { Page } from "../components/Page";
import { formatDateTime } from "../format";
import { inquiryPath, userPath } from "../paths";
import { RouterLink } from "../RouterLink";
import { useApi } from "../useApi";
import styles from "./InquiryDetailPage.module.css";
import { NotFoundPage } from "./NotFoundPage";

/** 直前に送った返信の結果（URL のクエリ `reply`） */
function ReplyNotice(props: { userName: string }) {
  const [searchParams] = useSearchParams();
  switch (searchParams.get("reply")) {
    case "replied":
      return (
        <Alert color="success" role="status">
          返信を送り、{props.userName} に通知しました。
        </Alert>
      );
    case "already-replied":
      return (
        <Alert color="info" role="status">
          送り直した返信はすでに送られています。
        </Alert>
      );
    default:
      return null;
  }
}

function InquiryConversation(props: {
  messages: InquiryDetailJson["messages"];
}) {
  return (
    <DetailSection title="やりとり">
      <ol className={`${common.stack} ${styles.list}`}>
        {props.messages.map((message) => {
          const isAdmin = message.sender === "admin";
          return (
            <li key={message.id}>
              <RecordCard className={isAdmin ? styles.adminMessage : undefined}>
                <p className={styles.meta}>
                  <span className={styles.sender}>
                    {isAdmin ? "運営（CANSHI）" : "ユーザー"}
                  </span>
                  <time dateTime={message.createdAt}>
                    {formatDateTime(message.createdAt)}
                  </time>
                </p>
                <p className={styles.body}>{message.body}</p>
              </RecordCard>
            </li>
          );
        })}
      </ol>
    </DetailSection>
  );
}

function InquiryReplyForm(props: {
  inquiryId: string;
  onReplied: (result: ReplyToInquiryResponse["result"]) => void;
}) {
  const [body, setBody] = useState("");
  const [failedReply, setFailedReply] = useState<ReplyToInquiryRequest | null>(
    null,
  );
  const [bodyError, setBodyError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  return (
    <DetailSection title="返信する">
      <form
        className={common.stack}
        onSubmit={async (event) => {
          event.preventDefault();
          if (isPending) {
            return;
          }
          setSendError(null);
          const error = inquiryReplyBodyError(body);
          setBodyError(error);
          if (error) {
            return;
          }

          const trimmedBody = body.trim();
          // 送信に失敗した返信と本文が同じときだけ、同じ ID を使う
          const reply: ReplyToInquiryRequest =
            failedReply?.body === trimmedBody
              ? failedReply
              : { messageId: crypto.randomUUID(), body: trimmedBody };
          setIsPending(true);
          try {
            const { result } = await sendJson<ReplyToInquiryResponse>(
              "POST",
              `${inquiryPath(props.inquiryId)}/replies`,
              reply,
            );
            setBody("");
            setFailedReply(null);
            props.onReplied(result);
          } catch (error) {
            setFailedReply(reply);
            setSendError(
              error instanceof ApiError
                ? error.message
                : "返信を送れませんでした。",
            );
          } finally {
            setIsPending(false);
          }
        }}
      >
        {sendError ? (
          <Alert color="error" role="alert">
            {sendError}
          </Alert>
        ) : null}
        <Textarea
          label="返信の内容"
          rows={6}
          maxLength={INQUIRY_MESSAGE_MAX_LENGTH}
          description={`${INQUIRY_MESSAGE_MAX_LENGTH}文字まで送れます。送ると、お問い合わせたユーザーに通知が届きます。取り消せません。`}
          value={body}
          onChange={(value) => {
            setBody(value);
            setBodyError(null);
          }}
          errorMessage={bodyError ?? undefined}
          isReadOnly={isPending}
        />
        <div>
          <Button type="submit" variant="primary" isDisabled={isPending}>
            {isPending ? "送信中..." : "返信する"}
          </Button>
        </div>
      </form>
    </DetailSection>
  );
}

export function InquiryDetailPage() {
  const inquiryId = useParams().inquiryId ?? "";
  const path = inquiryPath(inquiryId);
  const { state, reload } = useApi<InquiryDetailResponse>(path);
  const navigate = useNavigate();

  if (
    state.status === "error" &&
    state.error instanceof ApiError &&
    state.error.status === 404
  ) {
    return (
      <NotFoundPage message="お問い合わせが見つかりませんでした。ID が正しいか確かめてください。" />
    );
  }

  return (
    <Page
      title="お問い合わせの詳細"
      breadcrumb={[
        { label: "お問い合わせ", href: "/inquiries" },
        { label: "詳細" },
      ]}
    >
      <Loadable state={state} reload={reload}>
        {({ inquiry }) => (
          <>
            <ReplyNotice userName={inquiry.userName} />
            <DetailSection title="基本情報">
              <DetailFacts>
                <dt>ID</dt>
                <dd>
                  <code>{inquiry.id}</code>
                </dd>
                <dt>お問い合わせたユーザー</dt>
                <dd>
                  <RouterLink
                    href={userPath(inquiry.userId)}
                    className={common.link}
                  >
                    {inquiry.userName}
                  </RouterLink>
                </dd>
                <dt>状態</dt>
                <dd>
                  {inquiry.lastMessageSender === "user"
                    ? "返信待ち"
                    : "返信済み"}
                </dd>
                <dt>送った日時</dt>
                <dd>{formatDateTime(inquiry.createdAt)}</dd>
                <dt>最後のメッセージの日時</dt>
                <dd>{formatDateTime(inquiry.lastMessageAt)}</dd>
              </DetailFacts>
            </DetailSection>
            <InquiryConversation messages={inquiry.messages} />
            <InquiryReplyForm
              key={inquiry.id}
              inquiryId={inquiry.id}
              onReplied={(result) => {
                navigate(`${path}?reply=${result}`);
                reload();
              }}
            />
          </>
        )}
      </Loadable>
    </Page>
  );
}

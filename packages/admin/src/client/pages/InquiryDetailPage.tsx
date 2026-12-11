import { Alert, Button, RecordCard, Textarea } from "@canshi/shared/ui";
import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import type {
  CloseInquiryRequest,
  CloseInquiryResponse,
  InquiryDetailJson,
  InquiryDetailResponse,
  ReplyToInquiryRequest,
  ReplyToInquiryResponse,
} from "../../api/types";
import { inquiryReplyBodyError } from "../../inquiries/reply";
import {
  INQUIRY_CLOSED_BY_LABEL,
  INQUIRY_CLOSED_STATUSES,
  INQUIRY_MESSAGE_MAX_LENGTH,
  type InquiryClosedStatus,
  inquiryStatusLabel,
} from "../../models";
import { ApiError, sendJson } from "../api";
import common from "../common.module.css";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DetailFacts, DetailSection } from "../components/DetailSection";
import { Loadable } from "../components/Loadable";
import { Page } from "../components/Page";
import { formatDateTime } from "../format";
import { inquiryPath, userPath } from "../paths";
import { RouterLink } from "../RouterLink";
import { useApi } from "../useApi";
import styles from "./InquiryDetailPage.module.css";
import { NotFoundPage } from "./NotFoundPage";

/** 終える操作のボタン・確認ダイアログの名前（メインアプリの `INQUIRY_CLOSE_ACTION_LABEL` と揃える） */
const CLOSE_ACTION_LABEL: Record<InquiryClosedStatus, string> = {
  resolved: "解決済みにする",
  closed: "クローズする",
};

/** 終えた後に出す文言（メインアプリの `INQUIRY_CLOSED_LABEL` と揃える） */
const CLOSED_LABEL: Record<InquiryClosedStatus, string> = {
  resolved: "解決済みにしました。",
  closed: "クローズしました。",
};

/**
 * 直前の操作の結果。返信は URL のクエリ `reply`、解決済み・クローズにする操作は `close` に入れる。
 * 終えたお問い合わせでは返信のフォームと終える操作がなくなるため、失敗の理由もここに出す
 */
function ActionNotice(props: { userName: string }) {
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
    case "closed":
      return (
        <Alert color="error" role="alert">
          このお問い合わせは解決済み・クローズになっていたため、返信を送れませんでした。
        </Alert>
      );
  }
  const close = searchParams.get("close");
  if (close === "resolved" || close === "closed") {
    return (
      <Alert color="success" role="status">
        {CLOSED_LABEL[close]}
      </Alert>
    );
  }
  if (close === "conflict") {
    return (
      <Alert color="error" role="alert">
        ほかの操作で先に終えられていたため、状態を変えませんでした。今の状態を表示しています。
      </Alert>
    );
  }
  return null;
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
  /** 送る前にお問い合わせが終えられていた（ユーザーが解決済み・クローズにした） */
  onClosed: () => void;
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
            if (
              error instanceof ApiError &&
              error.status === 409 &&
              typeof error.body === "object" &&
              error.body !== null &&
              "code" in error.body &&
              error.body.code === "inquiry-closed"
            ) {
              props.onClosed();
              return;
            }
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

const CLOSE_CONFIRM: Record<InquiryClosedStatus, string> = {
  resolved:
    "このお問い合わせを解決済みにしますか？ユーザーも運営もメッセージを送れなくなり、元に戻せません。ユーザーには通知しません。",
  closed:
    "このお問い合わせをクローズしますか？ユーザーも運営もメッセージを送れなくなり、元に戻せません。ユーザーには通知しません。",
};

/** お問い合わせを解決済み・クローズにして終える操作。終えると戻せないため、確認ダイアログを挟む */
function InquiryCloseActions(props: {
  inquiryId: string;
  onClosed: (status: InquiryClosedStatus) => void;
  /** ほかの操作で先に別の状態で終えられていた */
  onConflict: () => void;
}) {
  const [dialog, setDialog] = useState<InquiryClosedStatus | null>(null);

  return (
    <DetailSection title="お問い合わせを終える">
      <p className={common.lead}>
        対応が終わったら解決済みに、解決していなくてもやりとりを終えるときはクローズにします。終えた後は、ユーザーも運営もメッセージを送れません。
      </p>
      <div className={styles.closeButtons}>
        {INQUIRY_CLOSED_STATUSES.map((status) => (
          <Button
            key={status}
            variant="secondary"
            aria-haspopup="dialog"
            onPress={() => setDialog(status)}
          >
            {CLOSE_ACTION_LABEL[status]}
          </Button>
        ))}
      </div>
      {INQUIRY_CLOSED_STATUSES.map((status) => (
        <ConfirmDialog
          key={status}
          open={dialog === status}
          title={CLOSE_ACTION_LABEL[status]}
          confirmLabel={CLOSE_ACTION_LABEL[status]}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            const request: CloseInquiryRequest = { status };
            try {
              await sendJson<CloseInquiryResponse>(
                "POST",
                `${inquiryPath(props.inquiryId)}/close`,
                request,
              );
            } catch (error) {
              if (error instanceof ApiError && error.status === 409) {
                setDialog(null);
                props.onConflict();
                return;
              }
              throw error;
            }
            setDialog(null);
            props.onClosed(status);
          }}
        >
          <p>{CLOSE_CONFIRM[status]}</p>
        </ConfirmDialog>
      ))}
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
            <ActionNotice userName={inquiry.userName} />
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
                <dd>{inquiryStatusLabel(inquiry)}</dd>
                {inquiry.closedAt && inquiry.closedBy ? (
                  <>
                    <dt>終えた日時</dt>
                    <dd>
                      {formatDateTime(inquiry.closedAt)}（
                      {INQUIRY_CLOSED_BY_LABEL[inquiry.closedBy]}が終えた）
                    </dd>
                  </>
                ) : null}
                <dt>送った日時</dt>
                <dd>{formatDateTime(inquiry.createdAt)}</dd>
                <dt>最後のメッセージの日時</dt>
                <dd>{formatDateTime(inquiry.lastMessageAt)}</dd>
              </DetailFacts>
            </DetailSection>
            <InquiryConversation messages={inquiry.messages} />
            {inquiry.status === "open" ? (
              <>
                <InquiryReplyForm
                  key={inquiry.id}
                  inquiryId={inquiry.id}
                  onReplied={(result) => {
                    navigate(`${path}?reply=${result}`);
                    reload();
                  }}
                  onClosed={() => {
                    navigate(`${path}?reply=closed`);
                    reload();
                  }}
                />
                <InquiryCloseActions
                  inquiryId={inquiry.id}
                  onClosed={(status) => {
                    navigate(`${path}?close=${status}`);
                    reload();
                  }}
                  onConflict={() => {
                    navigate(`${path}?close=conflict`);
                    reload();
                  }}
                />
              </>
            ) : (
              <DetailSection title="返信する">
                <p className={common.empty}>
                  このお問い合わせは{inquiryStatusLabel(inquiry)}
                  のため、返信できません。
                </p>
              </DetailSection>
            )}
          </>
        )}
      </Loadable>
    </Page>
  );
}

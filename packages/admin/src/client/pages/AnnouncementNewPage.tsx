import {
  Button,
  Checkbox,
  FormField,
  FormGroup,
  Textarea,
} from "@canshi/shared/ui";
import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  type AnnouncementErrors,
  announcementErrors,
  announcementNotificationBody,
} from "../../announcements/send";
import type {
  SendAnnouncementRequest,
  SendAnnouncementResponse,
} from "../../api/types";
import {
  ANNOUNCEMENT_BODY_MAX_LENGTH,
  ANNOUNCEMENT_TITLE_MAX_LENGTH,
} from "../../models";
import { sendJson } from "../api";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DetailFacts } from "../components/DetailSection";
import { Page } from "../components/Page";
import { ANNOUNCEMENTS_PATH, announcementPath } from "../paths";
import styles from "./AnnouncementNewPage.module.css";

const EMPTY_INPUT = {
  title: "",
  body: "",
  sendsPush: false,
  sendsEmail: false,
};

type AnnouncementInput = typeof EMPTY_INPUT;

/** 送る先の説明（確認のダイアログ） */
function destinations({ sendsPush, sendsEmail }: AnnouncementInput) {
  return [
    "通知センター",
    sendsPush ? "プッシュ通知" : null,
    sendsEmail ? "メール" : null,
  ]
    .filter(Boolean)
    .join("・");
}

/**
 * お知らせを送るフォーム。すべてのユーザーに届き、取り消せないため、通知に表示される文と送る先を
 * 確認のダイアログで確かめてから送る
 */
export function AnnouncementNewPage() {
  const navigate = useNavigate();
  const [input, setInput] = useState(EMPTY_INPUT);
  const [errors, setErrors] = useState<AnnouncementErrors>({});
  // 確認のダイアログに出して、決定したら送るお知らせ。閉じているあいだは null
  const [confirming, setConfirming] = useState<SendAnnouncementRequest | null>(
    null,
  );
  // 送れたか分からないまま閉じて、同じ内容をもう一度送ったときに 2 回届かないよう、同じ ID を使う
  const lastRequest = useRef<SendAnnouncementRequest | null>(null);

  const set = <K extends keyof AnnouncementInput>(
    key: K,
    value: AnnouncementInput[K],
  ) => setInput((current) => ({ ...current, [key]: value }));

  const confirm = () => {
    const invalid = announcementErrors(input);
    setErrors(invalid ?? {});
    if (invalid) {
      return;
    }
    const values = {
      ...input,
      title: input.title.trim(),
      body: input.body.trim(),
    };
    const last = lastRequest.current;
    const isSame =
      last !== null &&
      last.title === values.title &&
      last.body === values.body &&
      last.sendsPush === values.sendsPush &&
      last.sendsEmail === values.sendsEmail;
    const request = isSame ? last : { id: crypto.randomUUID(), ...values };
    lastRequest.current = request;
    setConfirming(request);
  };

  return (
    <Page
      title="お知らせを送る"
      breadcrumb={[
        { label: "お知らせ", href: ANNOUNCEMENTS_PATH },
        { label: "送る" },
      ]}
    >
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          confirm();
        }}
      >
        <FormField
          label="タイトル"
          description="通知の見出しと、プッシュ通知・メールの件名に使います。"
          value={input.title}
          onChange={(value) => set("title", value)}
          maxLength={ANNOUNCEMENT_TITLE_MAX_LENGTH}
          errorMessage={errors.title}
        />
        <Textarea
          label="本文"
          description={`${ANNOUNCEMENT_BODY_MAX_LENGTH}文字まで送れます。改行はそのまま表示し、https:// から始まる URL はリンクになります。通知には先頭の部分だけを表示し、「詳細を見る」から全文を読めます。`}
          rows={12}
          value={input.body}
          onChange={(value) => set("body", value)}
          maxLength={ANNOUNCEMENT_BODY_MAX_LENGTH}
          errorMessage={errors.body}
        />
        <FormGroup
          legend="通知センターのほかに送る方法"
          description="すべてのユーザーの通知センターに届きます。プッシュ通知・メールは、通知設定でオンにしているユーザーだけに、次の定期送信（15分ごと）で送ります。メールは、ほかの通知と合わせて1日100通までで、24時間以内に送れなかった分は届きません。"
        >
          <div className={styles.checkboxes}>
            <Checkbox
              isSelected={input.sendsPush}
              onChange={(selected) => set("sendsPush", selected)}
            >
              プッシュ通知で送る
            </Checkbox>
            <Checkbox
              isSelected={input.sendsEmail}
              onChange={(selected) => set("sendsEmail", selected)}
            >
              メールで送る
            </Checkbox>
          </div>
        </FormGroup>
        <div>
          <Button type="submit" variant="primary" aria-haspopup="dialog">
            内容を確かめる
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirming !== null}
        title="お知らせを送る"
        confirmLabel="すべてのユーザーに送る"
        onClose={() => setConfirming(null)}
        onConfirm={async () => {
          if (!confirming) {
            return;
          }
          await sendJson<SendAnnouncementResponse>(
            "POST",
            ANNOUNCEMENTS_PATH,
            confirming,
          );
          navigate(`${announcementPath(confirming.id)}?sent=1`);
        }}
      >
        <p>
          このお知らせを、すべてのユーザーに送りますか？送った後は、内容を変えたり取り消したりできません。
        </p>
        {confirming ? (
          <DetailFacts>
            <dt>タイトル</dt>
            <dd>{confirming.title}</dd>
            <dt>通知に表示する本文</dt>
            <dd>{announcementNotificationBody(confirming.body)}</dd>
            <dt>送る先</dt>
            <dd>{destinations(confirming)}</dd>
          </DetailFacts>
        ) : null}
      </ConfirmDialog>
    </Page>
  );
}

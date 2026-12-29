// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  inquiries,
  inquiryMessages,
  notifications,
  type User,
} from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import { MAX_AWAITING_INQUIRIES } from "@/domain/inquiries/inquiry";
import {
  AWAITING_INQUIRIES_LIMIT_MESSAGE,
  CLOSED_INQUIRY_MESSAGE,
} from "@/domain/inquiries/labels";
import { INQUIRY_MESSAGE_MAX_LENGTH } from "@/domain/inquiries/schema";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;

const at = (day: number) => new Date(`2026-12-0${day}T00:00:00Z`);

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  await db.insert(inquiries).values([
    {
      id: "replied",
      userId: "user-1",
      lastMessageSender: "admin",
      lastMessageAt: at(3),
    },
    {
      id: "closed",
      userId: "user-1",
      status: "closed",
      closedBy: "admin",
      closedAt: at(2),
      lastMessageSender: "user",
      lastMessageAt: at(1),
    },
    {
      id: "others",
      userId: "user-2",
      lastMessageSender: "admin",
      lastMessageAt: at(4),
    },
  ]);
  await db.insert(inquiryMessages).values([
    { inquiryId: "replied", sender: "user", body: "質問", createdAt: at(1) },
    { inquiryId: "replied", sender: "admin", body: "回答", createdAt: at(3) },
    { inquiryId: "closed", sender: "user", body: "要望", createdAt: at(1) },
    { inquiryId: "others", sender: "user", body: "秘密", createdAt: at(1) },
  ]);
  await db.insert(notifications).values({
    id: "notification",
    userId: "user-1",
    kind: "inquiry_replied",
    referenceId: "replied",
    dedupeKey: "inquiry_replied:1",
    title: "お問い合わせに返信がありました",
    body: "回答",
    url: "/contact/replied",
    dueAt: at(3),
  });
});

const FIELDS =
  "id summary status messages { sender body } lastMessageAt closedAt closedBy";
const REPLIED = {
  id: "replied",
  summary: "質問",
  status: "REPLIED",
  messages: [
    { sender: "USER", body: "質問" },
    { sender: "ADMIN", body: "回答" },
  ],
  lastMessageAt: at(3).toISOString(),
  closedAt: null,
  closedBy: null,
};
const CLOSED = {
  id: "closed",
  summary: "要望",
  status: "CLOSED",
  messages: [{ sender: "USER", body: "要望" }],
  lastMessageAt: at(1).toISOString(),
  closedAt: at(2).toISOString(),
  closedBy: "ADMIN",
};

const list = (args = "") =>
  executeGraphql(
    user,
    `{ viewer { inquiries${args} {
      totalCount pageInfo { hasNextPage endCursor } edges { node { ${FIELDS} } }
    } } }`,
  );
const create = (body: string, options = {}) =>
  executeGraphql(
    user,
    `mutation ($input: InquiryMessageInput!) { createInquiry(input: $input) { inquiry { ${FIELDS} } } }`,
    { input: { body } },
    options,
  );
const send = (id: string, body = "続き", options = {}) =>
  executeGraphql(
    user,
    `mutation ($id: ID!, $input: InquiryMessageInput!) {
      sendInquiryMessage(id: $id, input: $input) { inquiry { ${FIELDS} } }
    }`,
    { id, input: { body } },
    options,
  );
const close = (id: string, status: string) =>
  executeGraphql(
    user,
    `mutation ($id: ID!, $status: InquiryClosedStatus!) {
      closeInquiry(id: $id, status: $status) { inquiry { ${FIELDS} } }
    }`,
    { id, status },
  );
const notificationStatus = async () =>
  (await db.select().from(notifications))[0].status;

const limited = {
  env: {
    ACTION_RATE_LIMITER: { limit: async () => ({ success: false }) },
  },
};

describe("お問い合わせを読む", () => {
  it("自分のものだけを、最後のメッセージの新しい順に返す", async () => {
    const { data } = await list();
    expect(data.viewer.inquiries).toMatchObject({
      totalCount: 2,
      pageInfo: { hasNextPage: false },
      edges: [{ node: REPLIED }, { node: CLOSED }],
    });
  });

  it("カーソルで続きを読める", async () => {
    const first = (await list("(first: 1)")).data.viewer.inquiries;
    expect(first).toMatchObject({
      totalCount: 2,
      pageInfo: { hasNextPage: true },
      edges: [{ node: { id: "replied" } }],
    });
    const next = await list(`(first: 1, after: "${first.pageInfo.endCursor}")`);
    expect(next.data.viewer.inquiries).toMatchObject({
      pageInfo: { hasNextPage: false },
      edges: [{ node: { id: "closed" } }],
    });
  });

  it("会話は、お問い合わせの数によらず 1 回で読む", async () => {
    queries.length = 0;
    await list();
    expect(queries).toHaveLength(2);
  });

  it("1 件を読む。ほかのユーザーのものは、存在しないものと同じエラーにする", async () => {
    const read = (id: string) =>
      executeGraphql(
        user,
        `query ($id: ID!) { inquiry(id: $id) { ${FIELDS} } }`,
        { id },
      );
    expect((await read("closed")).data.inquiry).toEqual(CLOSED);
    const [others, missing] = [await read("others"), await read("missing")];
    expect(errorCodeOf(others)).toBe("NOT_FOUND");
    expect(others.errors?.[0].message).toBe(missing.errors?.[0].message);
  });
});

describe("お問い合わせを送る", () => {
  it("新しく送ると、返信待ちになる", async () => {
    const { data } = await create("  使い方を知りたいです ");
    expect(data.createInquiry.inquiry).toMatchObject({
      summary: "使い方を知りたいです",
      status: "AWAITING",
      messages: [{ sender: "USER", body: "使い方を知りたいです" }],
    });
    expect((await list()).data.viewer.inquiries.totalCount).toBe(3);
  });

  it("続きを送ると、返信待ちに戻り、返信の通知は完了になる", async () => {
    const { data } = await send("replied");
    expect(data.sendInquiryMessage.inquiry).toMatchObject({
      status: "AWAITING",
      messages: [...REPLIED.messages, { sender: "USER", body: "続き" }],
    });
    expect(await notificationStatus()).toBe("done");
  });

  it("本文の誤りは、画面と同じ文言で返す", async () => {
    for (const [body, message] of [
      [" ", /入力してください/],
      ["あ".repeat(INQUIRY_MESSAGE_MAX_LENGTH + 1), /文字以内/],
    ] as const) {
      for (const result of [await create(body), await send("replied", body)]) {
        expect(result.errors?.[0].extensions).toMatchObject({
          code: "BAD_USER_INPUT",
          fieldErrors: { body: [expect.stringMatching(message)] },
        });
      }
    }
  });

  it("返信を待っているものが上限に達していたら、新しく送れない", async () => {
    await db.insert(inquiries).values(
      Array.from({ length: MAX_AWAITING_INQUIRIES }, () => ({
        userId: "user-1",
        lastMessageSender: "user" as const,
        lastMessageAt: at(5),
      })),
    );
    const result = await create("もう 1 件");
    expect(errorCodeOf(result)).toBe("CONFLICT");
    expect(result.errors?.[0].message).toBe(AWAITING_INQUIRIES_LIMIT_MESSAGE);
  });

  it("終えたもの・ほかのユーザーのものには、続きを送れない", async () => {
    const closed = await send("closed");
    expect(errorCodeOf(closed)).toBe("CONFLICT");
    expect(closed.errors?.[0].message).toBe(CLOSED_INQUIRY_MESSAGE);
    expect(errorCodeOf(await send("others"))).toBe("NOT_FOUND");
    expect(await db.select().from(inquiryMessages)).toHaveLength(4);
  });

  it("短い時間に集中したら断る", async () => {
    expect(errorCodeOf(await create("質問", limited))).toBe("RATE_LIMITED");
    expect(errorCodeOf(await send("replied", "続き", limited))).toBe(
      "RATE_LIMITED",
    );
  });
});

describe("お問い合わせを終える", () => {
  it("解決済みにすると、返信の通知は完了になる", async () => {
    const { data } = await close("replied", "RESOLVED");
    expect(data.closeInquiry.inquiry).toMatchObject({
      status: "RESOLVED",
      closedBy: "USER",
      closedAt: expect.any(String),
    });
    expect(await notificationStatus()).toBe("done");
  });

  it("すでに終えていたら変えない。同じ状態なら成功し、違う状態ならエラーにする", async () => {
    expect((await close("closed", "CLOSED")).data.closeInquiry.inquiry).toEqual(
      CLOSED,
    );
    const result = await close("closed", "RESOLVED");
    expect(errorCodeOf(result)).toBe("CONFLICT");
    expect(result.errors?.[0].message).toBe(
      "このお問い合わせは、すでにクローズになっています",
    );
  });

  it("ほかのユーザーのものは、存在しないものと同じエラーにし、変えない", async () => {
    expect(errorCodeOf(await close("others", "CLOSED"))).toBe("NOT_FOUND");
    const [row] = await db
      .select()
      .from(inquiries)
      .where(eq(inquiries.id, "others"));
    expect(row.status).toBe("open");
  });
});

import type {
  Household,
  HouseholdInvitation,
  HouseholdMember,
} from "@/db/schema";

/**
 * 家（エンティティ）。メンバー（`HouseholdMember`）を持ち、オーナーはいつも 1 人。
 * 猫・支出・ごはん商品などは家に属し、家のメンバーだけが参照・編集できる
 */
/** 家への招待（エンティティ）。1 つの招待で参加できるのは 1 人だけ */
export type { Household, HouseholdInvitation, HouseholdMember };

/** 招待 URL の有効期間。発行から延長しない */
export const HOUSEHOLD_INVITATION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

/** 招待 URL のパス。トークンは発行したときにしか分からないため、URL もそのときに組み立てる */
export function householdInvitationPath(token: string) {
  return `/invitations/${token}`;
}

/**
 * 招待した人のアイコン画像のパス（`src/app/invitations/[token]/inviter-icon/route.ts`）。招待された人は
 * まだ同じ家のメンバーではなく、`/media/<ID>` では読めないため、招待のトークンで読む。
 * アイコンを変えたときに古い画像のキャッシュを使わないよう、画像の ID を付ける
 */
export function householdInviterIconPath(
  token: string,
  iconMediaAssetId: string,
) {
  return `/invitations/${encodeURIComponent(token)}/inviter-icon?v=${encodeURIComponent(iconMediaAssetId)}`;
}

/** 招待 URL のトークンに使う文字（`generateSessionToken` の base64url） */
const INVITATION_TOKEN_PATTERN = /^[A-Za-z0-9_-]+$/;

/**
 * 入力された招待 URL から、招待のトークンを取り出す。`https://…/invitations/<トークン>` の形の URL のほか、
 * `/invitations/<トークン>` のパスや、トークンだけの入力も受け付ける。
 * 開く先はいつもこのサービスの招待のページにするため、URL のドメインは見ない。
 * 招待 URL の形でなければ null
 */
export function householdInvitationTokenFromUrl(input: unknown): string | null {
  if (typeof input !== "string") {
    return null;
  }
  const value = input.trim();
  if (INVITATION_TOKEN_PATTERN.test(value)) {
    return value;
  }
  let pathname: string;
  try {
    pathname = new URL(value, "https://canshi.invalid").pathname;
  } catch {
    return null;
  }
  const match = /^\/invitations\/([^/]+)\/?$/.exec(pathname);
  if (!match) {
    return null;
  }
  const token = match[1];
  return INVITATION_TOKEN_PATTERN.test(token) ? token : null;
}

/** `now` に発行した招待の有効期限 */
export function householdInvitationExpiresAt(now: Date): Date {
  return new Date(now.getTime() + HOUSEHOLD_INVITATION_MAX_AGE_SECONDS * 1000);
}

/** 招待 URL を開いたユーザーに見せる、招待の状態を決めるための項目 */
export type HouseholdInvitationLookup = {
  householdId: string;
  householdName: string;
  createdByName: string;
  /** 招待した人のアイコン画像（media_assets）の ID。未設定なら null */
  createdByIconMediaAssetId: string | null;
  expiresAt: Date;
  acceptedByUserId: string | null;
  /** 開いたユーザーがすでにその家のメンバーか */
  isMember: boolean;
};

export type HouseholdInvitationPreview =
  /** 存在しない・期限切れ・使用済み・無効化済みの招待。どれなのかは区別しない */
  | { status: "invalid" }
  /** 開いたユーザーがすでにその家のメンバー */
  | { status: "member"; householdId: string; householdName: string }
  | {
      status: "valid";
      householdName: string;
      createdByName: string;
      createdByIconMediaAssetId: string | null;
      expiresAt: Date;
    };

/** 招待 URL を開いたユーザーに、招待された家と参加できるかどうかを返す */
export function toHouseholdInvitationPreview(
  invitation: HouseholdInvitationLookup | null,
  now: Date,
): HouseholdInvitationPreview {
  if (!invitation) {
    return { status: "invalid" };
  }
  // 参加済みのユーザーがもう一度開いた場合も、使用済みではなく参加済みとして案内する
  if (invitation.isMember) {
    return {
      status: "member",
      householdId: invitation.householdId,
      householdName: invitation.householdName,
    };
  }
  if (invitation.acceptedByUserId !== null || invitation.expiresAt <= now) {
    return { status: "invalid" };
  }
  return {
    status: "valid",
    householdName: invitation.householdName,
    createdByName: invitation.createdByName,
    createdByIconMediaAssetId: invitation.createdByIconMediaAssetId,
    expiresAt: invitation.expiresAt,
  };
}

import { normalizeEmail } from "@/domain/auth/email";
import { createSession } from "@/infrastructure/auth/sessions";
import {
  findOrCreateUserByEmail,
  findUserByEmail,
} from "@/infrastructure/auth/users";

/**
 * 認証済みのメールアドレスでログインする。メールアドレスのユーザー（いなければ新しく作った
 * ユーザー）のセッションを作り、Cookie に保存するトークンと有効期限を返す。
 * `userAgent` はログインしたブラウザの User-Agent で、端末一覧に表示するためにセッションに保存する。
 * `isNewUser` は、このログインでユーザーを新しく作ったか（はじめてのログインか）。
 * はじめてガイドをはじめるかどうかの判断に使う
 */
export async function loginWithEmail(
  email: string,
  userAgent: string | null,
  d1: D1Database,
) {
  const { user, isNewUser } = await findOrCreateLoginUser(email, d1);
  const session = await createSession(user.id, { userAgent }, d1);
  return { ...session, userId: user.id, isNewUser };
}

/** 認証済みのメールアドレスのユーザーを探し、いなければ作る */
export async function findOrCreateLoginUser(
  verifiedEmail: string,
  d1: D1Database,
) {
  const email = normalizeEmail(verifiedEmail);
  const user = await findUserByEmail(email, d1);
  if (user) {
    return { user, isNewUser: false };
  }
  // 同時に同じメールアドレスでログインした場合は、もう一方が作ったユーザーが返る
  const created = await findOrCreateUserByEmail(email, d1);
  return { user: created, isNewUser: true };
}

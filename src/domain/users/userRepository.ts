/**
 * ユーザーのプロフィールの保存先。ログイン・セッションは `src/infrastructure/auth` で扱う。
 * 実装は `src/infrastructure/users/userRepository.ts`
 */
export interface UserRepository {
  /** ユーザーの名前を変える */
  rename(userId: string, name: string): Promise<void>;
}

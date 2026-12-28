import { TbUser } from "react-icons/tb";
import { ImagePreview } from "@/components/ui";
import { mediaThumbnailUrl } from "@/features/media/domain/view";
import styles from "./UserAvatar.module.css";

type UserAvatarProps = {
  className?: string;
  name: string;
  iconMediaAssetId: string | null;
  /**
   * 画像の URL。なければ `iconMediaAssetId` のサムネイル（`/media/<id>/thumbnail`）を使う。
   * 同じ家のメンバー以外のアイコンを、別の経路で配信して表示するときに渡す
   */
  iconUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
};

/**
 * ユーザーのアイコン画像。画像がなければ人のアイコンを表示する。
 * 画像はアップロード時に正方形に切り抜き済みのため、円形に切り取って表示する
 */
export function UserAvatar({
  className,
  name,
  iconMediaAssetId,
  iconUrl,
  size = "sm",
}: UserAvatarProps) {
  const src =
    iconUrl ?? (iconMediaAssetId ? mediaThumbnailUrl(iconMediaAssetId) : null);
  return (
    <span
      className={[styles.avatar, styles[size], className]
        .filter(Boolean)
        .join(" ")}
    >
      <ImagePreview
        src={src}
        alt={`${name}のアイコン`}
        className={src ? styles.image : styles.placeholder}
        fallback={<TbUser aria-hidden="true" size="60%" />}
        fallbackLabel={`${name}のアイコンなし`}
        loading="eager"
      />
    </span>
  );
}

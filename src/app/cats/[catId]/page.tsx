import { notFound } from "next/navigation";
import { ViewTransition } from "react";
import { TbPencil } from "react-icons/tb";
import {
  Badge,
  Breadcrumb,
  ButtonLink,
  Collapsible,
  Heading,
} from "@/components/ui";
import { getAccessibleCat } from "@/features/auth/presentation/session";
import {
  calculateAge,
  calculateTimeSinceAdoption,
  formatAge,
  formatTimeSinceAdoption,
} from "@/features/cats/domain/age";
import { formatBirthDate } from "@/features/cats/domain/birthDate";
import { toBirthdayCelebrationCat } from "@/features/cats/domain/birthday";
import { SEX_LABEL } from "@/features/cats/domain/labels";
import {
  formatMemorialDate,
  getAgeReferenceDate,
} from "@/features/cats/domain/memorial";
import { deleteCatAction } from "@/features/cats/presentation/actions";
import { BirthdayCelebration } from "@/features/cats/presentation/BirthdayCelebration";
import { CatAvatar } from "@/features/cats/presentation/CatAvatar";
import { catPageMetadata } from "@/features/cats/presentation/catPageMetadata";
import {
  catAvatarTransition,
  catNameTransition,
} from "@/features/cats/presentation/catTransition";
import { DeleteCatButton } from "@/features/cats/presentation/DeleteCatButton";
import { MemorialBadge } from "@/features/cats/presentation/MemorialBadge";
import { MemorialNotice } from "@/features/cats/presentation/MemorialNotice";
import { RecordNavGrid } from "@/features/cats/presentation/RecordNavGrid";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const generateMetadata = catPageMetadata((catName) => catName);

type CatDetailPageProps = {
  params: Promise<{ catId: string }>;
};

export default async function CatDetailPage({ params }: CatDetailPageProps) {
  const { catId } = await params;
  const cat = await getAccessibleCat(catId);

  if (!cat) {
    notFound();
  }

  // メモリーへ移した猫の年齢・お迎えからの期間は、メモリーへ移した日で止める
  const ageReferenceDate = getAgeReferenceDate(cat);
  const timeSinceAdoption = cat.adoptedAt
    ? calculateTimeSinceAdoption(cat.adoptedAt, ageReferenceDate)
    : null;

  return (
    <main className={styles.main}>
      {cat.memorialDate ? null : (
        <BirthdayCelebration cats={[toBirthdayCelebrationCat(cat)]} />
      )}
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name },
        ]}
      />

      <div className={styles.profile}>
        <ViewTransition {...catAvatarTransition(cat.id)}>
          <CatAvatar
            name={cat.name}
            profileMediaAssetId={cat.profileMediaAssetId}
            size="lg"
          />
        </ViewTransition>
        <div className={styles.nameRow}>
          <div className={styles.nameGroup}>
            <ViewTransition {...catNameTransition(cat.id)}>
              <h1 className={styles.name}>{cat.name}</h1>
            </ViewTransition>
            {cat.memorialDate ? <MemorialBadge /> : null}
          </div>
          <ButtonLink
            href={`/cats/${cat.id}/edit`}
            variant="secondary"
            leftIcon={TbPencil}
            className={styles.settingsLink}
          >
            ねこの編集
          </ButtonLink>
        </div>
      </div>

      {cat.memorialDate ? (
        <MemorialNotice>
          <p>
            {formatMemorialDate(cat.memorialDate)}
            にメモリーに移しました。これまでの記録を思い出として見返せます。
          </p>
        </MemorialNotice>
      ) : null}

      <Collapsible
        title="基本情報"
        storageKey="canshi:cat-basic-info-expanded"
        // 開閉を読むまでは、下の記録の導線も page.module.css で隠す
        reserveExpandedSpace
      >
        <Badge>{SEX_LABEL[cat.sex]}</Badge>
        <dl className={styles.details}>
          <dt>生年月日</dt>
          <dd>
            {cat.birthDate
              ? formatBirthDate(cat.birthDate, cat.birthDatePrecision)
              : "未設定"}
            {cat.birthDate
              ? `（${formatAge(calculateAge(cat.birthDate, ageReferenceDate))}）`
              : ""}
          </dd>
          <dt>猫種</dt>
          <dd>{cat.breed ?? "未設定"}</dd>
          <dt>お迎え日</dt>
          <dd>
            {cat.adoptedAt ?? "未設定"}
            {timeSinceAdoption
              ? `（お迎えから${formatTimeSinceAdoption(timeSinceAdoption)}）`
              : ""}
          </dd>
          {cat.memorialDate ? (
            <>
              <dt>メモリー</dt>
              <dd>{cat.memorialDate}</dd>
            </>
          ) : null}
        </dl>
      </Collapsible>

      <section>
        <Heading level={2} size="md" className={styles.recordHeading}>
          記録
        </Heading>
        <RecordNavGrid catId={cat.id} />
      </section>

      <div className={styles.actions}>
        <DeleteCatButton
          action={deleteCatAction.bind(null, cat.id)}
          catName={cat.name}
        />
      </div>
    </main>
  );
}

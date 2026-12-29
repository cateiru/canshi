import { ViewTransition } from "react";
import { TbPencil } from "react-icons/tb";
import {
  Badge,
  Breadcrumb,
  ButtonLink,
  Collapsible,
  Heading,
} from "@/components/ui";
import {
  calculateAge,
  calculateTimeSinceAdoption,
  formatAge,
  formatTimeSinceAdoption,
} from "@/domain/cats/age";
import { formatBirthDate } from "@/domain/cats/birthDate";
import { toBirthdayCelebrationCat } from "@/domain/cats/birthday";
import { SEX_LABEL } from "@/domain/cats/labels";
import {
  formatMemorialDate,
  getAgeReferenceDate,
} from "@/domain/cats/memorial";
import { GraphqlQueryFallback } from "@/presentation/graphql/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/presentation/graphql/client/useGraphqlQuery";
import {
  CatHighlights,
  useCatHighlights,
} from "@/presentation/highlights/CatHighlights";
import { notFound } from "@/presentation/navigation/router";
import { PageTitle } from "@/presentation/shared/PageTitle";
import { BirthdayCelebration } from "./BirthdayCelebration";
import { CatAvatar } from "./CatAvatar";
import styles from "./CatDetailPage.module.css";
import { CatDetailPageDocument } from "./cats.generated";
import { catAvatarTransition, catNameTransition } from "./catTransition";
import { toCatView } from "./catView";
import { MemorialBadge } from "./MemorialBadge";
import { MemorialNotice } from "./MemorialNotice";
import { RecordNavGrid } from "./RecordNavGrid";

/** 猫の詳細。基本情報と、記録への導線・ハイライトを出す */
export function CatDetailPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(CatDetailPageDocument, { id: catId });
  // 基本情報を読み終わるのを待たずに、同時に読み始める
  const highlightsQuery = useCatHighlights(catId);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  if (!query.data.cat) {
    notFound();
  }
  const cat = toCatView(query.data.cat);
  // メモリーへ移した猫の年齢・お迎えからの期間は、メモリーへ移した日で止める
  const ageReferenceDate = getAgeReferenceDate(cat);
  const timeSinceAdoption = cat.adoptedAt
    ? calculateTimeSinceAdoption(cat.adoptedAt, ageReferenceDate)
    : null;

  return (
    <main className={styles.main}>
      <PageTitle>{cat.name}</PageTitle>
      {cat.memorialDate ? null : (
        <BirthdayCelebration cats={[toBirthdayCelebrationCat(cat)]} />
      )}
      <Breadcrumb
        items={[{ label: "ねこ一覧", href: "/cats" }, { label: cat.name }]}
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
        // 開閉を読むまでは、下の記録の導線・ハイライトも CatDetailPage.module.css で隠す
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

      <CatHighlights catId={cat.id} query={highlightsQuery} />
    </main>
  );
}

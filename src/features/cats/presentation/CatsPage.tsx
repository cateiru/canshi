import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { ViewTransition } from "react";
import { TbPlus, TbSettings } from "react-icons/tb";
import {
  Badge,
  ButtonLink,
  Collapsible,
  IconButtonLink,
} from "@/components/ui";
import {
  calculateAge,
  calculateTimeSinceAdoption,
  formatAge,
  formatTimeSinceAdoption,
} from "@/domain/cats/age";
import { toBirthdayCelebrationCat } from "@/domain/cats/birthday";
import { SEX_LABEL } from "@/domain/cats/labels";
import { getAgeReferenceDate, isMemorialCat } from "@/domain/cats/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { Link } from "@/features/navigation/Link";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { BirthdayCelebration } from "./BirthdayCelebration";
import { CatAvatar } from "./CatAvatar";
import { CatIcon } from "./CatIcon";
import { CatsAddMenu } from "./CatsAddMenu";
import styles from "./CatsPage.module.css";
import { CatsPageDocument } from "./cats.generated";
import { catAvatarTransition, catNameTransition } from "./catTransition";
import { type CatView, toCatView } from "./catView";
import { MemorialBadge } from "./MemorialBadge";

/** 家ごとの開閉状態を保存する localStorage のキー */
function householdExpandedStorageKey(householdId: string) {
  return `canshi:cats-household-expanded:${householdId}`;
}

/** ねこ一覧。所属する家ごとにまとめて出す */
export function CatsPage() {
  const query = useGraphqlQuery(CatsPageDocument, {});

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const households = query.data.households.map(({ cats, ...household }) => ({
    ...household,
    cats: cats.map(toCatView),
  }));

  return (
    <main className={styles.main}>
      <BirthdayCelebration
        cats={households
          .flatMap(({ cats }) => cats)
          .filter((cat) => !isMemorialCat(cat))
          .map(toBirthdayCelebrationCat)}
      />
      <div className={styles.header}>
        <RecordPageHeading icon={CatIcon}>ねこ一覧</RecordPageHeading>
        {/* 家がないと猫を登録できないため、家を作成するまでは下の案内から家を作成してもらう */}
        {households.length > 0 ? <CatsAddMenu /> : null}
      </div>

      {households.length === 0 ? (
        <Surface className={styles.emptyState}>
          <ScaledIcon icon={CatIcon} aria-hidden="true" size={32} />
          <p>所属している家がありません。</p>
          <p>
            ねこを登録するには家が必要です。家を作成するか、家族から届いた招待
            URL を開いて家に参加してください。
          </p>
          <ButtonLink
            href="/settings/households/new?from=cats"
            variant="primary"
            leftIcon={TbPlus}
          >
            家を作成する
          </ButtonLink>
        </Surface>
      ) : (
        <div className={styles.households}>
          {households.map(({ id, name, cats }) => (
            <Collapsible
              key={id}
              title={name}
              titleAside={`${cats.length}匹`}
              headerActions={
                <IconButtonLink
                  href={`/settings/households/${encodeURIComponent(id)}`}
                  icon={TbSettings}
                  aria-label={`${name}の設定`}
                />
              }
              storageKey={householdExpandedStorageKey(id)}
              // 閉じて保存した家があっても、読み込み後に下の家が持ち上がるのを見せない
              reserveExpandedSpace
            >
              {cats.length === 0 ? (
                <div className={styles.householdEmpty}>
                  <p>この家にはまだねこが登録されていません。</p>
                  {/* 登録画面でこの家を最初から選んでおく */}
                  <ButtonLink
                    href={`/cats/new?householdId=${encodeURIComponent(id)}`}
                    variant="primary"
                  >
                    最初のねこを登録する
                  </ButtonLink>
                </div>
              ) : (
                <ul className={styles.householdCats}>
                  {cats.map((cat) => (
                    <li key={cat.id}>
                      <CatCard cat={cat} />
                    </li>
                  ))}
                </ul>
              )}
            </Collapsible>
          ))}
        </div>
      )}
    </main>
  );
}

function CatCard({ cat }: { cat: CatView }) {
  // メモリーへ移した猫の年齢・お迎えからの期間は、メモリーへ移した日で止める
  const ageReferenceDate = getAgeReferenceDate(cat);
  const timeSinceAdoption = cat.adoptedAt
    ? calculateTimeSinceAdoption(cat.adoptedAt, ageReferenceDate)
    : null;

  return (
    <Link href={`/cats/${cat.id}`} className={styles.cardLink}>
      <Surface className={styles.catCard}>
        <div className={styles.cardBody}>
          <ViewTransition {...catAvatarTransition(cat.id)}>
            <CatAvatar
              name={cat.name}
              profileMediaAssetId={cat.profileMediaAssetId}
            />
          </ViewTransition>
          <div>
            <ViewTransition {...catNameTransition(cat.id)}>
              <h3 className={styles.catName}>{cat.name}</h3>
            </ViewTransition>
            <div className={styles.badges}>
              <Badge>{SEX_LABEL[cat.sex]}</Badge>
              {isMemorialCat(cat) ? <MemorialBadge /> : null}
            </div>
            {cat.birthDate ? (
              <p>{formatAge(calculateAge(cat.birthDate, ageReferenceDate))}</p>
            ) : null}
            {timeSinceAdoption ? (
              <p>
                お迎えから
                {formatTimeSinceAdoption(timeSinceAdoption)}
              </p>
            ) : null}
          </div>
        </div>
      </Surface>
    </Link>
  );
}

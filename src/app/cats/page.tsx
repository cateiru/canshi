import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import type { Metadata } from "next";
import Link from "next/link";
import { ViewTransition } from "react";
import { TbPlus, TbSettings } from "react-icons/tb";
import {
  Badge,
  Breadcrumb,
  ButtonLink,
  Collapsible,
  IconButtonLink,
} from "@/components/ui";
import type { Cat } from "@/db/schema";
import { requireUser } from "@/features/auth/presentation/session";
import {
  calculateAge,
  calculateTimeSinceAdoption,
  formatAge,
  formatTimeSinceAdoption,
} from "@/features/cats/domain/age";
import { toBirthdayCelebrationCat } from "@/features/cats/domain/birthday";
import { SEX_LABEL } from "@/features/cats/domain/labels";
import {
  getAgeReferenceDate,
  isMemorialCat,
} from "@/features/cats/domain/memorial";
import { BirthdayCelebration } from "@/features/cats/presentation/BirthdayCelebration";
import { CatAvatar } from "@/features/cats/presentation/CatAvatar";
import { CatIcon } from "@/features/cats/presentation/CatIcon";
import { CatsAddMenu } from "@/features/cats/presentation/CatsAddMenu";
import {
  catAvatarTransition,
  catNameTransition,
} from "@/features/cats/presentation/catTransition";
import { MemorialBadge } from "@/features/cats/presentation/MemorialBadge";
import {
  listCatsForUser,
  listHouseholdsForUser,
} from "@/features/households/infrastructure/queries";
import { groupCatsByHousehold } from "@/features/households/presentation/groupCats";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ねこ一覧",
};

/** 家ごとの開閉状態を保存する localStorage のキー */
function householdExpandedStorageKey(householdId: string) {
  return `canshi:cats-household-expanded:${householdId}`;
}

function CatCardList({ catList }: { catList: Cat[] }) {
  return (
    <ul className={styles.householdCats}>
      {catList.map((cat) => {
        // メモリーへ移した猫の年齢・お迎えからの期間は、メモリーへ移した日で止める
        const ageReferenceDate = getAgeReferenceDate(cat);
        const timeSinceAdoption = cat.adoptedAt
          ? calculateTimeSinceAdoption(cat.adoptedAt, ageReferenceDate)
          : null;

        return (
          <li key={cat.id}>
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
                      <p>
                        {formatAge(
                          calculateAge(cat.birthDate, ageReferenceDate),
                        )}
                      </p>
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
          </li>
        );
      })}
    </ul>
  );
}

export default async function CatsPage() {
  const user = await requireUser();
  const [householdList, catList] = await Promise.all([
    listHouseholdsForUser(user.id),
    listCatsForUser(user.id),
  ]);
  const groups = groupCatsByHousehold(householdList, catList);

  return (
    <main className={styles.main}>
      <BirthdayCelebration
        cats={catList
          .filter((cat) => !isMemorialCat(cat))
          .map(toBirthdayCelebrationCat)}
      />
      <Breadcrumb
        items={[{ label: "トップ", href: "/home" }, { label: "ねこ一覧" }]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={CatIcon}>ねこ一覧</RecordPageHeading>
        {/* 家がないと猫を登録できないため、家を作成するまでは下の案内から家を作成してもらう */}
        {householdList.length > 0 ? <CatsAddMenu /> : null}
      </div>

      {groups.length === 0 ? (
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
          {groups.map(({ household, cats }) => (
            <Collapsible
              key={household.id}
              title={household.name}
              titleAside={`${cats.length}匹`}
              headerActions={
                <IconButtonLink
                  href={`/settings/households/${encodeURIComponent(household.id)}`}
                  icon={TbSettings}
                  aria-label={`${household.name}の設定`}
                />
              }
              storageKey={householdExpandedStorageKey(household.id)}
              // 閉じて保存した家があっても、読み込み後に下の家が持ち上がるのを見せない
              reserveExpandedSpace
            >
              {cats.length === 0 ? (
                <div className={styles.householdEmpty}>
                  <p>この家にはまだねこが登録されていません。</p>
                  {/* 登録画面でこの家を最初から選んでおく */}
                  <ButtonLink
                    href={`/cats/new?householdId=${encodeURIComponent(household.id)}`}
                    variant="primary"
                  >
                    最初のねこを登録する
                  </ButtonLink>
                </div>
              ) : (
                <CatCardList catList={cats} />
              )}
            </Collapsible>
          ))}
        </div>
      )}
    </main>
  );
}

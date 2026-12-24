import {
  CAT_COAT_COLORS,
  CAT_NEUTER_STATUSES,
  type Cat,
  cats,
} from "@/db/schema";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import { listCatsForUser } from "@/features/households/infrastructure/queries";
import { requireCat } from "./graphqlAccess";

/** 猫。ログイン中のユーザーが参照できることを確かめた猫だけを返す */
export const catRef = graphqlObjectRef<Cat>("Cat");

export function defineCatGraphql(builder: GraphqlBuilder) {
  const CatSexEnum = builder.enumType("CatSex", {
    description: "性別",
    values: graphqlEnumValues(cats.sex.enumValues),
  });

  const CatBirthDatePrecisionEnum = builder.enumType("CatBirthDatePrecision", {
    description:
      "生年月日のうち、わかっている範囲。YEAR・MONTH のとき、わからない部分は 1 月・1 日で補ってある",
    values: graphqlEnumValues(cats.birthDatePrecision.enumValues),
  });

  const CatNeuterStatusEnum = builder.enumType("CatNeuterStatus", {
    description: "避妊・去勢手術の状況",
    values: graphqlEnumValues(CAT_NEUTER_STATUSES),
  });

  const CatCoatColorEnum = builder.enumType("CatCoatColor", {
    description: "毛色（ベース色）",
    values: graphqlEnumValues(CAT_COAT_COLORS),
  });

  builder.objectType(catRef(builder), {
    description: "ねこ",
    fields: (t) => ({
      id: t.exposeID("id"),
      name: t.exposeString("name"),
      sex: t.expose("sex", { type: CatSexEnum }),
      birthDate: t.expose("birthDate", { type: "LocalDate", nullable: true }),
      birthDatePrecision: t.expose("birthDatePrecision", {
        type: CatBirthDatePrecisionEnum,
      }),
      breed: t.exposeString("breed", { nullable: true, description: "猫種" }),
      adoptedAt: t.expose("adoptedAt", {
        type: "LocalDate",
        nullable: true,
        description: "お迎え日",
      }),
      neuterStatus: t.expose("neuterStatus", {
        type: CatNeuterStatusEnum,
        nullable: true,
      }),
      coatColor: t.expose("coatColor", {
        type: CatCoatColorEnum,
        nullable: true,
      }),
      memorialDate: t.expose("memorialDate", {
        type: "LocalDate",
        nullable: true,
        description:
          "メモリーへ移した日。null でなければ、記録やプロフィールを変更できない",
      }),
    }),
  });

  builder.queryField("cats", (t) =>
    t.field({
      type: [catRef(builder)],
      description:
        "ログイン中のユーザーが参照できる（所属する家の）ねこ。新しく登録した順",
      resolve: (_root, _args, { user, env }) =>
        listCatsForUser(user.id, env.DB),
    }),
  );

  builder.queryField("cat", (t) =>
    t.field({
      type: catRef(builder),
      nullable: true,
      description:
        "ねこ 1 匹。存在しない・参照できないときは、どちらも NOT_FOUND",
      args: { id: t.arg.id({ required: true }) },
      resolve: (_root, { id }, ctx) => requireCat(ctx, id),
    }),
  );
}

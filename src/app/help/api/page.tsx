import { Heading } from "@/components/ui";
import {
  API_GRAPHQL_PATH,
  API_MEDIA_UPLOAD_PATH,
  API_SCHEMA_PATH,
  MAX_MUTATIONS_PER_REQUEST,
} from "@/features/api/domain/endpoint";
import {
  API_MUTATION_EXAMPLE,
  API_MUTATION_EXAMPLE_VARIABLES,
  API_OPERATION_GROUPS,
  API_QUERY_EXAMPLE,
  type ApiOperation,
} from "@/features/api/domain/operations";
import { HelpArticle } from "@/features/help/HelpArticle";
import { HelpCodeBlock } from "@/features/help/HelpCodeBlock";
import helpStyles from "@/features/help/HelpContent.module.css";
import { HelpSteps } from "@/features/help/HelpSteps";
import { getHelpTopic } from "@/features/help/topics";
import { pageMeta } from "@/features/shared/pageMeta";
import { Surface } from "@/features/shared/Surface";
import { SITE_ORIGIN } from "@/features/shared/siteOrigin";
import styles from "./page.module.css";

const SLUG = "api";

export const meta = pageMeta({
  title: getHelpTopic(SLUG).title,
  canonical: true,
});

const endpoint = `${SITE_ORIGIN}${API_GRAPHQL_PATH}`;

const example = graphqlExample({ query: API_QUERY_EXAMPLE });

const writeExample = graphqlExample({
  // JSON の文字列には改行を入れられないため、1 行にする
  query: API_MUTATION_EXAMPLE.replace(/\s+/g, " "),
  variables: API_MUTATION_EXAMPLE_VARIABLES,
});

const uploadExample = `curl ${SITE_ORIGIN}${API_MEDIA_UPLOAD_PATH} \\
  -H "Authorization: Bearer <トークン>" \\
  -F "file=@photo.jpg"`;

function graphqlExample(body: object) {
  return `curl ${endpoint} \\
  -H "Authorization: Bearer <トークン>" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(body)}'`;
}

const KIND_LABEL: Record<ApiOperation["kind"], string> = {
  query: "読む",
  mutation: "書く",
};

export default function ApiHelpPage() {
  return (
    <HelpArticle
      slug={SLUG}
      lead={
        <p>
          API
          を使うと、自分で作ったプログラムなどから、ねこの記録を読んだり追加したりできます。プログラムを作る人向けの機能です。ChatGPT
          などの AI のアプリから使うときは、API
          ではなく「AIとの接続」を使ってください。
        </p>
      }
      related={["ai-connections", "records"]}
    >
      <Surface title="使いはじめる" gap="md">
        <HelpSteps
          steps={[
            {
              title: "API トークンを発行します",
              body: (
                <>
                  <p>
                    設定の「外部接続」の「APIトークン」を開き、「トークンを発行する」を押します。トークンの名前と有効期限、権限を選びます。
                  </p>
                  <p>
                    「読む」はいつでもできます。記録の追加・編集もするときは、「書く」にチェックを入れてください。
                  </p>
                  <p>
                    発行したトークンは、そのときにしか表示されません。安全な場所に保存し、ほかの人に見せないでください。
                  </p>
                </>
              ),
              screenshot: {
                name: "api-token-new",
                alt: "APIトークンを発行する画面。有効期限と、権限の「読む」「書く」のチェックボックスが並んでいる",
              },
            },
            {
              title: "トークンを付けて API を呼びます",
              body: (
                <>
                  <p>
                    API は GraphQL です。読むときも書くときも、同じ URL に POST
                    で送ります。リクエストの Authorization
                    ヘッダーに、「Bearer」に続けてトークンを指定します。次の例では、ねこの一覧を取得します。
                  </p>
                  <HelpCodeBlock code={example} />
                  <p>
                    追加・編集するときは、内容を variables
                    で送ります。次の例では、体重の記録を追加します。
                  </p>
                  <HelpCodeBlock code={writeExample} />
                </>
              ),
            },
            {
              title: "写真・動画を付けます",
              body: (
                <>
                  <p>
                    記録に写真・動画を付けるときは、先にファイルを送ります。動画では、一覧に表示する画像も
                    thumbnail に指定してください。
                  </p>
                  <HelpCodeBlock code={uploadExample} />
                  <p>
                    応答の asset の id を、記録を追加・編集するときの
                    mediaAssetIds に指定します。
                  </p>
                </>
              ),
            },
          ]}
        />
      </Surface>

      <Surface title="ブラウザで試す" gap="md">
        <p>
          <a
            href={API_GRAPHQL_PATH}
            target="_blank"
            rel="noopener"
            className={helpStyles.inlineLink}
          >
            API を試す画面
          </a>
          （GraphiQL）を開くと、使える項目を調べたり、書いたクエリをその場で実行したりできます。
        </p>
        <ul className={helpStyles.points}>
          <li>
            画面の下の Headers にある canshi_xxxx
            を、発行したトークンに書き換えてから実行します。
          </li>
          <li>
            書いたクエリはブラウザに残りますが、トークンは残りません。画面を開き直したら、もう一度入れてください。
          </li>
          <li>
            追加・編集を実行すると、実際の記録が変わります。試すだけなら、「書く」を許可していないトークンを使うと安心です。
          </li>
        </ul>
      </Surface>

      <Surface title="API の決まり" gap="md">
        <ul className={helpStyles.points}>
          <li>
            応答は JSON です。失敗したときは、本文の errors
            に、エラーの説明（message）と種類（extensions の
            code）が入ります。一部の項目だけが失敗したときなど、HTTP
            のステータスが 200 でも errors が入ることがあります。
          </li>
          <li>
            記録の一覧は、ページに分けて返します。続きを読むときは、pageInfo の
            endCursor を after に指定します。
          </li>
          <li>
            1 回のリクエストで行える書き込みは {MAX_MUTATIONS_PER_REQUEST}{" "}
            件までです。一度に読む量が多すぎるときも断るため、項目や件数を減らしてください。
          </li>
          <li>
            短い時間に多くのリクエストを送ると、HTTP のステータス 429（code は
            RATE_LIMITED）で断ります。Retry-After
            ヘッダーの秒数だけ待ってから、送り直してください。
          </li>
          <li>日付・時刻は日本時間で指定します。</li>
          <li>
            読み書きできるのは、トークンを発行した人が参加している家のものだけです。ほかの家のねこは、存在しないねこと同じ扱いになります。
          </li>
          <li>
            ねこ・記録・家の削除と、家のメンバーの管理は、API
            ではできません。CANSHI の画面で行ってください。
          </li>
          <li>
            項目ごとのくわしい説明は、GraphQL のスキーマにあります。次の URL
            は、トークンなしで読めます。
          </li>
        </ul>
        <HelpCodeBlock code={`${SITE_ORIGIN}${API_SCHEMA_PATH}`} />
      </Surface>

      <Surface title="できること" gap="md">
        <p>
          「読む」は query、「書く」は mutation
          の項目の名前です。「書く」は、トークンに「書く」を許可したときだけ使えます。
        </p>
        {API_OPERATION_GROUPS.map((group) => (
          <section
            key={group.label}
            aria-label={group.label}
            className={styles.group}
          >
            <Heading level={3} size="md">
              {group.label}
            </Heading>
            <ul className={styles.routes}>
              {group.operations.map(({ name, kind, summary }) => (
                <li key={name} className={styles.route}>
                  <code className={styles.endpoint}>
                    <span className={styles.method}>{KIND_LABEL[kind]}</span>
                    {name}
                  </code>
                  <span className={styles.summary}>{summary}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </Surface>

      <Surface title="トークンを管理する" gap="md">
        <ul className={helpStyles.points}>
          <li>
            設定の「外部接続」の「APIトークン」で、発行したトークンの一覧と、権限・有効期限・最後に使った日時を確認できます。
          </li>
          <li>
            「権限を変更」から、「書く」を許可するかをあとから変更できます。有効期限は変更できないため、新しいトークンを発行してください。
          </li>
          <li>
            「発行し直しが必要」と表示されているトークンは、前の版の
            API（/api/v1）のものです。新しい API
            では使えないため、新しいトークンを発行してください。
          </li>
          <li>
            使わなくなったトークンや、漏れたおそれのあるトークンは削除してください。すぐに使えなくなります。
          </li>
          <li>
            不正な利用を調べられるよう、API を呼んだ日時・IP
            アドレス・User-Agent
            などを記録しています。トークンを削除すると、この記録も消えます。
          </li>
        </ul>
      </Surface>
    </HelpArticle>
  );
}

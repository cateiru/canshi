// `@canshi/shared/ui` のリンクを含むコンポーネントに、アプリのリンク（`@/features/navigation/Link`）を差し込む。
// Server Component からも使えるよう、Context ではなく props（`linkComponent`）で渡す
import {
  type BreadcrumbProps,
  type ButtonLinkProps,
  type CursorPaginationProps,
  type FilterTabsProps,
  type FooterProps,
  type HelpTooltipProps,
  type IconButtonLinkProps,
  type LinkComponent,
  type LinkProps,
  type MonthNavProps,
  type NavCardProps,
  type PaginationProps,
  Breadcrumb as SharedBreadcrumb,
  ButtonLink as SharedButtonLink,
  CursorPagination as SharedCursorPagination,
  FilterTabs as SharedFilterTabs,
  Footer as SharedFooter,
  HelpTooltip as SharedHelpTooltip,
  IconButtonLink as SharedIconButtonLink,
  MonthNav as SharedMonthNav,
  NavCard as SharedNavCard,
  Pagination as SharedPagination,
} from "@canshi/shared/ui";
import { HELP_INDEX_HREF } from "@/features/help/constants";
import { PRIVACY_PATH, TERMS_PATH } from "@/features/legal/constants";
import { LegalDocumentLink } from "@/features/legal/LegalDocumentLink";
import { Link as RouterLink } from "@/features/navigation/Link";
import { version } from "../../../package.json";

const Link: LinkComponent = RouterLink;

export function ButtonLink(props: ButtonLinkProps) {
  return <SharedButtonLink linkComponent={Link} {...props} />;
}

export function IconButtonLink(props: IconButtonLinkProps) {
  return <SharedIconButtonLink linkComponent={Link} {...props} />;
}

export function HelpTooltip(props: HelpTooltipProps) {
  return <SharedHelpTooltip linkComponent={Link} {...props} />;
}

export function NavCard(props: NavCardProps) {
  return <SharedNavCard linkComponent={Link} {...props} />;
}

export function Breadcrumb(props: BreadcrumbProps) {
  return <SharedBreadcrumb linkComponent={Link} {...props} />;
}

export function FilterTabs(props: FilterTabsProps) {
  return <SharedFilterTabs linkComponent={Link} {...props} />;
}

export function Pagination(props: PaginationProps) {
  return <SharedPagination linkComponent={Link} {...props} />;
}

export function CursorPagination(props: CursorPaginationProps) {
  return <SharedCursorPagination linkComponent={Link} {...props} />;
}

export function MonthNav(props: MonthNavProps) {
  return <SharedMonthNav linkComponent={Link} {...props} />;
}

/** どのページからも開けるよう、フッターに並べるリンク */
const FOOTER_LINKS = [
  { label: "利用規約", href: TERMS_PATH },
  { label: "プライバシーポリシー", href: PRIVACY_PATH },
  { label: "ヘルプ", href: HELP_INDEX_HREF },
];

/**
 * フッターのリンク。利用規約・プライバシーポリシーへは、ログイン画面から開いたときのログイン後の
 * 遷移先（`callbackUrl`）を引き継ぐ（ログイン画面の同意の文のリンクと同じ）
 */
function FooterLink(props: LinkProps) {
  if (props.href === TERMS_PATH || props.href === PRIVACY_PATH) {
    return <LegalDocumentLink {...props} />;
  }
  return <Link {...props} />;
}

/** バージョンはこのアプリの `package.json` の `version` を表示する */
export function Footer(props: Omit<FooterProps, "version">) {
  return (
    <SharedFooter
      linkComponent={FooterLink}
      version={version}
      links={FOOTER_LINKS}
      {...props}
    />
  );
}

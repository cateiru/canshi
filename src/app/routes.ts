import { readdirSync } from "node:fs";
import { join } from "node:path";
import {
  getAppDirectory,
  layout,
  type RouteConfig,
  type RouteConfigEntry,
  route,
} from "@react-router/dev/routes";

/**
 * `page.tsx` の置き場所から、URL との対応を作る。`cats/[catId]/page.tsx` は `/cats/:catId`、
 * `terms/changes/[[date]]/page.tsx` は `/terms/changes` と `/terms/changes/:date` になる。
 * `layout.tsx` は、同じディレクトリと、その下のページを包む
 */
export default [
  layout("PageBoundary.tsx", [...pageRoutes(""), route("*", "not-found.tsx")]),
] satisfies RouteConfig;

function pageRoutes(directory: string): RouteConfigEntry[] {
  const entries = readdirSync(join(getAppDirectory(), directory), {
    withFileTypes: true,
  }).sort((a, b) => a.name.localeCompare(b.name));
  const hasFile = (name: string) =>
    entries.some((entry) => entry.isFile() && entry.name === name);

  const routes = entries
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => pageRoutes(join(directory, entry.name)));
  if (hasFile("page.tsx")) {
    routes.unshift(
      route(toRoutePath(directory) || "/", join(directory, "page.tsx")),
    );
  }
  return hasFile("layout.tsx")
    ? [layout(join(directory, "layout.tsx"), routes)]
    : routes;
}

function toRoutePath(directory: string) {
  return directory
    .split("/")
    .map((segment) =>
      segment.replace(/^\[\[(\w+)\]\]$/, ":$1?").replace(/^\[(\w+)\]$/, ":$1"),
    )
    .join("/");
}

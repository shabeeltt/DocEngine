// small settings remembered in this browser.
// kept in cookies so the server renders the page the same way on refresh, with no flash.

export const PAGE_SIZE_COOKIE = "docengine-page-size";
export const TEMPLATE_VIEW_COOKIE = "docengine-template-view";

export const PAGE_SIZE_OPTIONS = [10, 25, 50];

export type TemplateView = "list" | "grid";

// rows per page for tables, 10 when nothing valid is saved
export function readPageSize(value: string | undefined): number {
  const size = Number(value);
  return PAGE_SIZE_OPTIONS.includes(size) ? size : PAGE_SIZE_OPTIONS[0];
}

// templates show as a compact list unless grid was picked
export function readTemplateView(value: string | undefined): TemplateView {
  return value === "grid" ? "grid" : "list";
}

// save a setting for a year, browser only
export function savePreference(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}

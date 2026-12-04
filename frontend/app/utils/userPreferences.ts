// small settings remembered in this browser, the same way the theme is

const PAGE_SIZE_KEY = "docengine-page-size";

export const PAGE_SIZE_OPTIONS = [10, 25, 50];

// saved rows per page for tables, 10 when nothing valid is saved
export function getSavedPageSize(): number {
  if (typeof window === "undefined") return PAGE_SIZE_OPTIONS[0];
  try {
    const saved = Number(localStorage.getItem(PAGE_SIZE_KEY));
    return PAGE_SIZE_OPTIONS.includes(saved) ? saved : PAGE_SIZE_OPTIONS[0];
  } catch {
    return PAGE_SIZE_OPTIONS[0];
  }
}

export function savePageSize(size: number) {
  try {
    localStorage.setItem(PAGE_SIZE_KEY, String(size));
  } catch {}
}

import { useState } from "react";
import { useSearchParams } from "next/navigation";

// keep small bits of page state (tab, search, filters) in the address bar,
// so a refresh or a shared link opens the same view.
// replaceState changes the url without a reload or a server request.

// set or remove query params, a null or empty value removes the param.
// "push" adds a step to the browser history, so the back button returns to the view before.
// small changes like typing a search replace the current step instead.
export function setUrlParams(values: Record<string, string | null>, mode: "replace" | "push" = "replace") {
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const query = params.toString();
  const url = query ? `?${query}` : window.location.pathname;
  if (mode === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

// one query param as state.
// the screen updates on the same click (no waiting for the url), and the value
// follows the url again whenever the url changes from outside (links, back, refresh).
export function useUrlParam(key: string): [string | null, (value: string | null, mode?: "replace" | "push") => void] {
  const urlValue = useSearchParams().get(key);
  const [value, setValue] = useState(urlValue);
  const [lastUrlValue, setLastUrlValue] = useState(urlValue);
  if (urlValue !== lastUrlValue) {
    setLastUrlValue(urlValue);
    setValue(urlValue);
  }

  const update = (next: string | null, mode: "replace" | "push" = "replace") => {
    setValue(next || null);
    setUrlParams({ [key]: next }, mode);
  };

  return [value, update];
}

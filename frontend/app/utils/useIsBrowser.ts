import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

// false while the server renders, true in the browser. use it for anything that depends on
// the visitor's clock, time zone or locale, so the server and the browser never disagree.
export function useIsBrowser(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

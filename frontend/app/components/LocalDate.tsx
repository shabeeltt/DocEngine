"use client";

import { useIsBrowser } from "../utils/useIsBrowser";

interface LocalDateProps {
  value: string;
  options?: Intl.DateTimeFormatOptions;
}

// a date in the visitor's own format and time zone. it is only written in the browser,
// so the server and the browser never disagree about the text.
export default function LocalDate({ value, options }: LocalDateProps) {
  const inBrowser = useIsBrowser();
  return <time dateTime={value}>{inBrowser ? new Date(value).toLocaleString(undefined, options) : ""}</time>;
}

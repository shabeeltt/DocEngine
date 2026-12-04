"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// thin bar at the top of the page while a link is loading the next page
export default function NavigationProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");

  // the new page has rendered, so finish the bar
  const route = `${pathname}?${searchParams}`;
  const [lastRoute, setLastRoute] = useState(route);
  if (route !== lastRoute) {
    setLastRoute(route);
    if (status === "loading") setStatus("done");
  }

  // hide shortly after finishing, or give up after 10 seconds if the page never changed
  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), status === "done" ? 300 : 10000);
    return () => clearTimeout(timer);
  }, [status]);

  // start the bar when an internal link to another page is clicked.
  // listens in the bubble phase so a click handler that stops the event (like a cancelled
  // "leave without saving?" prompt) also stops the bar.
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement)?.closest("a");
      if (!link || !link.href) return;

      const url = new URL(link.href, window.location.href);
      const isOtherPage =
        url.origin === window.location.origin && url.pathname !== window.location.pathname;
      const opensElsewhere =
        link.hasAttribute("download") || link.target === "_blank" || event.ctrlKey || event.metaKey || event.shiftKey;

      if (isOtherPage && !opensElsewhere) setStatus("loading");
    };

    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  // the bar stays mounted at 0 width while idle so the next start animates from the left
  const styles = {
    idle: { width: "0%", opacity: 0, transition: "none" },
    // slow crawl to 80% while the next page loads
    loading: { width: "80%", opacity: 1, transition: "width 8s cubic-bezier(0.1, 0.8, 0.2, 1)" },
    // quick finish, then fade out
    done: { width: "100%", opacity: 0, transition: "width 150ms ease-out, opacity 300ms ease-in" },
  };

  return (
    <div aria-hidden="true" className="fixed top-0 left-0 right-0 z-[9999] h-0.5 pointer-events-none">
      <div
        className="h-full bg-terracotta"
        style={styles[status]}
      />
    </div>
  );
}

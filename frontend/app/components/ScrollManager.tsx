"use client";

import { useEffect } from "react";

// manages scroll behavior, removes url hash pollution, and resets scroll on reload
export default function ScrollManager() {
  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }

    // strip hash from address bar if present on load or refresh
    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search
      );
    }

    // ensure immediate reset to top on mount
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });

    // intercept in-page anchor clicks to scroll smoothly without adding hash to url
    const handleClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest("a");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (href && href.startsWith("#") && href.length > 1) {
        const targetId = href.slice(1);
        const targetElement = document.getElementById(targetId);
        if (targetElement) {
          e.preventDefault();
          targetElement.scrollIntoView({ behavior: "smooth" });
        } else if (href === "#signin" || href === "#signup" || href === "#docs") {
          e.preventDefault();
        }
      }
    };

    document.addEventListener("click", handleClick);
    return () => {
      document.removeEventListener("click", handleClick);
    };
  }, []);

  return null;
}


"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// lightweight global top progress bar for smooth route transitions
export default function NavigationProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [progress, setProgress] = useState(0);
  const [isVisible, setIsVisible] = useState(false);

  // when the route changes, jump to 100%
  const route = `${pathname}?${searchParams}`;
  const [lastRoute, setLastRoute] = useState(route);
  if (route !== lastRoute) {
    setLastRoute(route);
    if (isVisible) setProgress(100);
  }

  // after reaching 100%, fade out and reset
  useEffect(() => {
    if (progress !== 100) return;
    const timer = setTimeout(() => {
      setIsVisible(false);
      setProgress(0);
    }, 250);
    return () => clearTimeout(timer);
  }, [progress]);

  // capture internal link clicks to start progress bar immediately
  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      const target = (event.target as HTMLElement)?.closest("a");
      if (!target || !target.href) return;

      const currentOrigin = window.location.origin;
      const targetUrl = new URL(target.href, window.location.href);

      // check if it is an internal same-origin link navigating to a different page
      if (
        targetUrl.origin === currentOrigin &&
        targetUrl.pathname !== window.location.pathname &&
        !target.hasAttribute("download") &&
        target.target !== "_blank" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey
      ) {
        setIsVisible(true);
        setProgress(30);

        const trickleTimer1 = setTimeout(() => setProgress(60), 200);
        const trickleTimer2 = setTimeout(() => setProgress(80), 500);

        return () => {
          clearTimeout(trickleTimer1);
          clearTimeout(trickleTimer2);
        };
      }
    };

    document.addEventListener("click", handleDocumentClick, { capture: true });
    return () => {
      document.removeEventListener("click", handleDocumentClick, { capture: true });
    };
  }, []);

  if (!isVisible && progress === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-[9999] h-[2.5px] pointer-events-none bg-transparent"
    >
      <div
        className="h-full bg-terracotta transition-all duration-300 ease-out shadow-[0_0_8px_rgba(217,143,86,0.6)]"
        style={{
          width: `${progress}%`,
          opacity: progress === 100 ? 0 : 1,
          transition: progress === 100 ? "width 200ms ease-out, opacity 250ms ease-in" : "width 350ms cubic-bezier(0.1, 0.5, 0.1, 1)",
        }}
      />
    </div>
  );
}


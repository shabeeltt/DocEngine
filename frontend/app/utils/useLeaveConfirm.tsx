"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmationDialog from "../components/ConfirmationDialog";

// guards a page that has unsaved work.
// links inside the app ask with our own dialog. refresh and closing the tab get the
// browser's own prompt, because browsers do not allow a custom one there.
export function useLeaveConfirm(hasUnsavedWork: boolean, message: string) {
  const router = useRouter();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    if (!hasUnsavedWork) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // older browsers only show the prompt when returnValue is set
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedWork]);

  // use as onClick on a Link
  const confirmLeave = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // nothing to lose, or opening in a new tab: let the link work normally
    if (!hasUnsavedWork || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    // the top loading bar listens for link clicks on the document too, this keeps it from starting
    e.nativeEvent.stopImmediatePropagation();
    setPendingHref(e.currentTarget.getAttribute("href"));
  };

  const leave = () => {
    const href = pendingHref;
    setPendingHref(null);
    if (href) router.push(href);
  };

  const leaveDialog = (
    <ConfirmationDialog
      isOpen={pendingHref !== null}
      title="Leave without saving?"
      description={message}
      confirmLabel="Leave"
      cancelLabel="Stay"
      variant="danger"
      onConfirm={leave}
      onClose={() => setPendingHref(null)}
    />
  );

  return { confirmLeave, leaveDialog };
}

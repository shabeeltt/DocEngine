"use client";

import { useEffect } from "react";

// how far the pointer may move between press and release and still count as a click
const CLICK_TOLERANCE = 5;

// things that open or navigate when clicked
const CLICKABLE = "a, tr, [role='link']";

// a drag over a link, a clickable row or a clickable card (usually to select text) ends with
// a click on it, which would navigate or open it. this cancels that click, so only a clean
// click or enter opens things. buttons are left alone.
export default function TextSelectionGuard() {
  useEffect(() => {
    let pressX = 0;
    let pressY = 0;
    let hadSelection = false;

    const selectedText = () => window.getSelection()?.toString().trim() || "";

    const handlePointerDown = (event: PointerEvent) => {
      pressX = event.clientX;
      pressY = event.clientY;
      // text already selected before this press: a clean click here only clears it, so it may open
      hadSelection = selectedText() !== "";
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const clickable = target?.closest(CLICKABLE);
      if (!clickable || target?.closest("button")) return;
      // keyboard enter also fires a click, with no pointer position: always allowed
      if (event.detail === 0) return;

      const moved = Math.hypot(event.clientX - pressX, event.clientY - pressY) > CLICK_TOLERANCE;
      // this press selected text inside the element (a drag shorter than the tolerance)
      const selectedNow = !hadSelection && selectedText() !== "" && clickable.contains(window.getSelection()?.anchorNode ?? null);

      if (moved || selectedNow) {
        // runs before react's own handlers, so neither the link nor the card reacts
        event.preventDefault();
        event.stopPropagation();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("click", handleClick, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("click", handleClick, true);
    };
  }, []);

  return null;
}

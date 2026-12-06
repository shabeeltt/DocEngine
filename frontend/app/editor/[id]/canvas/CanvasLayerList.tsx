"use client";

import { useEffect, useRef } from "react";
import { Lock, type LucideIcon } from "lucide-react";
import type { CanvasElement, CanvasElementType } from "../../../utils/canvasTypes";

interface CanvasLayerListProps {
  // in stacking order: the first is at the back, the last is on top
  elements: CanvasElement[];
  selectedIds: string[];
  // additive: shift or ctrl was held, so the element is added to or removed from the selection
  onSelect: (id: string, additive: boolean) => void;
  labelOf: (element: CanvasElement) => string;
  iconOf: Record<CanvasElementType, LucideIcon>;
  // elements hidden by "show only when" with the current test data
  isHidden: (element: CanvasElement) => boolean;
  // the row under the mouse, so the page can outline that element
  onHover: (id: string | null) => void;
}

// the elements on the page, the one drawn on top first
export default function CanvasLayerList({ elements, selectedIds, onSelect, labelOf, iconOf, isHidden, onHover }: CanvasLayerListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const rows = [...elements].reverse();
  const order = elements.map((el) => el.id).join(",");

  // keep the selected row in view, also after it moves up or down the stack
  useEffect(() => {
    const row = listRef.current?.querySelector<HTMLElement>("[aria-pressed='true']");
    row?.scrollIntoView({ block: "nearest" });
  }, [selectedIds, order]);

  return (
    <div ref={listRef} data-layer-list className="py-1" onPointerLeave={() => onHover(null)}>
      {rows.map((element) => {
        const Icon = iconOf[element.type];
        const selected = selectedIds.includes(element.id);
        const hidden = isHidden(element);
        return (
          <button
            key={element.id}
            type="button"
            aria-pressed={selected}
            onPointerEnter={() => onHover(element.id)}
            onClick={(event) => onSelect(element.id, event.shiftKey || event.ctrlKey || event.metaKey)}
            className={`w-full h-7 px-2 flex items-center gap-2 rounded-md text-left cursor-pointer transition-colors ${
              selected ? "bg-[#D98F56]/15 text-primary" : "text-muted hover:text-primary hover:bg-surface-subtle"
            }`}
            title={hidden ? "Hidden with the current test data" : undefined}
          >
            <Icon className={`w-3.5 h-3.5 shrink-0 ${selected ? "text-[#D98F56]" : ""}`} />
            <span className={`truncate text-xs ${hidden ? "opacity-60" : ""}`}>{labelOf(element)}</span>
            {element.locked && <Lock className="ml-auto w-3 h-3 shrink-0" aria-label="Locked" />}
          </button>
        );
      })}
    </div>
  );
}

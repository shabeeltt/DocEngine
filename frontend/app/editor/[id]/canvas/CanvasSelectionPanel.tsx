"use client";

import {
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignCenterHorizontal,
  CopyPlus,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { PanelGroup } from "./CanvasFields";
import type { AlignMode } from "../../../utils/canvasGeometry";

interface CanvasSelectionPanelProps {
  count: number;
  // locked elements stay where they are when aligning or moving
  lockedCount: number;
  onAlign: (mode: AlignMode) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

const ALIGN_BUTTONS: { mode: AlignMode; label: string; icon: LucideIcon }[] = [
  { mode: "left", label: "Align left edges", icon: AlignStartVertical },
  { mode: "center", label: "Align centres across", icon: AlignCenterVertical },
  { mode: "right", label: "Align right edges", icon: AlignEndVertical },
  { mode: "top", label: "Align top edges", icon: AlignStartHorizontal },
  { mode: "middle", label: "Align middles", icon: AlignCenterHorizontal },
  { mode: "bottom", label: "Align bottom edges", icon: AlignEndHorizontal },
];

// shown when several elements are selected: line them up, copy or remove them together
export default function CanvasSelectionPanel({ count, lockedCount, onAlign, onDuplicate, onRemove }: CanvasSelectionPanelProps) {
  const iconButton =
    "h-7 inline-flex items-center justify-center rounded-md border border-theme bg-surface text-muted hover:text-primary cursor-pointer transition-colors";
  const textButton =
    "h-7 px-2 inline-flex items-center gap-1.5 rounded-md border border-theme bg-surface text-xs text-primary hover:bg-surface-subtle cursor-pointer transition-colors";

  return (
    <div className="text-xs">
      <div className="px-3 py-3 border-b border-theme">
        <div className="text-xs font-medium text-primary">{count} elements selected</div>
        <p className="mt-1 text-[11px] text-muted leading-relaxed">
          Drag the dashed box or use the arrow keys to move them together.
          {lockedCount > 0 && ` ${lockedCount} locked ${lockedCount === 1 ? "element stays" : "elements stay"} in place.`}
        </p>
      </div>
      <PanelGroup title="Align">
        <div className="grid grid-cols-6 gap-1">
          {ALIGN_BUTTONS.map(({ mode, label, icon: Icon }) => (
            <button key={mode} type="button" onClick={() => onAlign(mode)} className={iconButton} title={label} aria-label={label}>
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>
      </PanelGroup>
      <PanelGroup title="Selection">
        <div className="flex gap-1.5">
          <button type="button" onClick={onDuplicate} className={textButton} title="Duplicate (Ctrl D)">
            <CopyPlus className="w-3.5 h-3.5 text-muted" />
            Duplicate
          </button>
          <button type="button" onClick={onRemove} className={textButton} title="Remove (Delete)">
            <Trash2 className="w-3.5 h-3.5 text-muted" />
            Remove
          </button>
        </div>
      </PanelGroup>
    </div>
  );
}

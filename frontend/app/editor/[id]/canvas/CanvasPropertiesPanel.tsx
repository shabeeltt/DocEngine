"use client";

import { useEffect, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Italic,
  Lock,
  LockOpen,
  Underline,
  X,
} from "lucide-react";
import VariableField from "../../../components/VariableField";
import SelectMenu from "../../../components/SelectMenu";
import { showToast } from "../../../components/Toaster";
import { ChoiceButtons, ColorField, NumberField, PanelGroup, ToggleButton, panelInput, panelLabel } from "./CanvasFields";
import { CANVAS_ELEMENT_LABELS, CANVAS_LIMITS, type CanvasElement, type TextStyle, type ShapeStyle } from "../../../utils/canvasTypes";
import { IMAGE_VARIABLE } from "../../../utils/canvasSanitizer";
import { safeImageUrl } from "../../../utils/templateCompiler";
import { PIXELS_PER_MM, placementOnPage, rotatedBounds, roundMm } from "../../../utils/canvasGeometry";

import type { LayerMove } from "../../../utils/canvasGeometry";
export type { LayerMove };

interface CanvasPropertiesPanelProps {
  element: CanvasElement;
  // group joins quick changes to one field into one undo step
  onChange: (patch: Partial<CanvasElement>, group?: string) => void;
  onLayerMove: (move: LayerMove) => void;
  canMove: { up: boolean; down: boolean };
  // variable names offered after typing "{{" and in "show only when"
  variables: string[];
  page: { width: number; height: number };
  onMoveOntoPage: () => void;
  // characters used by images uploaded into other elements of this design
  uploadedImageSize: number;
}

// an image is stored inside the design, so keep it small enough for the request size limit
const MAX_IMAGE_BYTES = 100 * 1024;
// all uploaded images of one design together, as data url characters (about 220 KB of files)
const MAX_UPLOADED_IMAGE_CHARACTERS = 300_000;
const MAX_CODE_VALUE = { qr_code: 1000, barcode: 200 };

const warningClass = "flex items-start gap-2 px-2 py-1.5 rounded-md border border-[#D98F56]/40 bg-[#D98F56]/10 text-[11px] text-primary";

// how far a text runs past its box, read from the page in the editor. null when it fits.
function useTextOverflow(element: CanvasElement): { width: number; height: number } | null {
  const [overflow, setOverflow] = useState<{ width: number; height: number } | null>(null);
  // measured after the page has drawn the latest change, on every render of the panel
  useEffect(() => {
    if (element.type !== "text") return;
    const frameId = requestAnimationFrame(() => {
      const frame = document.querySelector<HTMLElement>(`[data-canvas-page] [data-element-id="${element.id}"]`);
      const content = frame?.firstElementChild as HTMLElement | null;
      if (!frame || !content) return;
      // sizes before the page zoom, in css pixels
      const neededHeight = content.scrollHeight;
      const neededWidth = content.scrollWidth;
      const tooTall = neededHeight > frame.clientHeight + 1;
      const tooWide = neededWidth > frame.clientWidth + 1;
      const next = tooTall || tooWide ? { width: neededWidth / PIXELS_PER_MM, height: neededHeight / PIXELS_PER_MM } : null;
      setOverflow((previous) =>
        previous === next ||
        (previous && next && Math.abs(previous.width - next.width) < 0.01 && Math.abs(previous.height - next.height) < 0.01)
          ? previous
          : next
      );
    });
    return () => cancelAnimationFrame(frameId);
  });
  return element.type === "text" ? overflow : null;
}

const FONT_OPTIONS = [
  { value: "sans", label: "Sans (Arial)" },
  { value: "serif", label: "Serif (Times)" },
  { value: "mono", label: "Mono (Courier)" },
];

const WEIGHT_OPTIONS = [
  { value: "400", label: "Regular" },
  { value: "500", label: "Medium" },
  { value: "600", label: "Semibold" },
  { value: "700", label: "Bold" },
];

const textareaClass =
  "w-full p-2 bg-surface border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted resize-y";

// the largest font size (in half points) at which the text fits its box without splitting a word.
// it tries sizes on the real text in the editor, then puts the styles back before the screen updates.
function largestFittingFontSize(id: string, current: number, min: number): number | null {
  const frame = document.querySelector<HTMLElement>(`[data-canvas-page] [data-element-id="${id}"]`);
  const content = frame?.firstElementChild as HTMLElement | null;
  if (!frame || !content) return null;
  const saved = { fontSize: content.style.fontSize, maxHeight: content.style.maxHeight, overflow: content.style.overflow, wrap: content.style.overflowWrap };
  content.style.maxHeight = "none";
  content.style.overflow = "visible";
  // a word wider than the box counts as not fitting, instead of being split across lines
  content.style.overflowWrap = "normal";
  const fits = (size: number) => {
    content.style.fontSize = `${size}pt`;
    return content.scrollHeight <= frame.clientHeight + 0.5 && content.scrollWidth <= frame.clientWidth + 0.5;
  };
  let best = min;
  if (fits(min)) {
    let low = min;
    let high = current;
    while (high - low > 0.25) {
      const middle = (low + high) / 2;
      if (fits(middle)) low = middle;
      else high = middle;
    }
    best = Math.floor(low * 2) / 2;
  }
  content.style.fontSize = saved.fontSize;
  content.style.maxHeight = saved.maxHeight;
  content.style.overflow = saved.overflow;
  content.style.overflowWrap = saved.wrap;
  return best;
}

export default function CanvasPropertiesPanel({
  element,
  onChange,
  onLayerMove,
  canMove,
  variables,
  page,
  onMoveOntoPage,
  uploadedImageSize,
}: CanvasPropertiesPanelProps) {
  const id = element.id;
  const L = CANVAS_LIMITS;
  const textOverflow = useTextOverflow(element);
  const placement = placementOnPage(rotatedBounds(element, element.rotation), page);
  const layerButton =
    "w-7 h-7 inline-flex items-center justify-center rounded-md border border-theme bg-surface text-muted hover:text-primary cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-default";

  const setTextStyle = (patch: Partial<TextStyle>, group?: string) => {
    if (element.type !== "text") return;
    onChange({ style: { ...element.style, ...patch } } as Partial<CanvasElement>, group);
  };
  const setShapeStyle = (patch: Partial<ShapeStyle>, group?: string) => {
    if (element.type !== "rectangle" && element.type !== "ellipse") return;
    onChange({ style: { ...element.style, ...patch } } as Partial<CanvasElement>, group);
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    // the accept list is only a hint to the file picker, so check the real type too
    if (!["image/png", "image/jpeg", "image/svg+xml", "image/webp"].includes(file.type)) {
      showToast("Use a PNG, JPG, SVG or WebP image", { tone: "error" });
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showToast("Image must be under 100 KB", { tone: "error" });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result);
      if (!src.startsWith("data:image/")) {
        showToast("This file could not be read as an image", { tone: "error" });
        return;
      }
      if (uploadedImageSize + src.length > MAX_UPLOADED_IMAGE_CHARACTERS) {
        showToast("Uploaded images in one design can add up to about 220 KB. Use an https link for this one.", { tone: "error" });
        return;
      }
      // a renamed file can claim to be an image, so only keep it if the browser can draw it
      const probe = new Image();
      probe.onload = () => onChange({ src } as Partial<CanvasElement>);
      probe.onerror = () => showToast("This file is not a readable image", { tone: "error" });
      probe.src = src;
    };
    reader.onerror = () => showToast("This file could not be read", { tone: "error" });
    reader.readAsDataURL(file);
  };

  return (
    <div className="text-xs">
      {/* name and stacking order */}
      <div className="px-3 py-3 border-b border-theme space-y-2">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={element.name}
            maxLength={80}
            onChange={(e) => onChange({ name: e.target.value }, `name:${id}`)}
            className={`${panelInput} font-medium`}
            aria-label="Element name"
            title="Rename element"
          />
          <span className="text-[11px] text-muted whitespace-nowrap">{CANVAS_ELEMENT_LABELS[element.type]}</span>
        </div>
        <div className="flex items-center gap-1">
          {/* the buttons only light up when something overlaps, otherwise the order makes no visible difference */}
          <span className="text-[11px] text-muted mr-1" title="Which element is drawn on top where they overlap">
            Order
          </span>
          <button type="button" className={layerButton} disabled={!canMove.up} onClick={() => onLayerMove("front")} title={canMove.up ? "Bring to front (Ctrl Shift ])" : "Already on top of everything it overlaps"}>
            <ArrowUpToLine className="w-3.5 h-3.5" />
          </button>
          <button type="button" className={layerButton} disabled={!canMove.up} onClick={() => onLayerMove("forward")} title={canMove.up ? "Bring forward, above the next element it overlaps (Ctrl ])" : "Already on top of everything it overlaps"}>
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button type="button" className={layerButton} disabled={!canMove.down} onClick={() => onLayerMove("backward")} title={canMove.down ? "Send backward, below the next element it overlaps (Ctrl [)" : "Already below everything it overlaps"}>
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button type="button" className={layerButton} disabled={!canMove.down} onClick={() => onLayerMove("back")} title={canMove.down ? "Send to back (Ctrl Shift [)" : "Already below everything it overlaps"}>
            <ArrowDownToLine className="w-3.5 h-3.5" />
          </button>
          <div className="ml-auto flex items-center gap-1.5">
            {element.locked && <span className="text-[11px] text-[#D98F56]">Locked</span>}
            <ToggleButton
              active={Boolean(element.locked)}
              onChange={(locked) => onChange({ locked: locked || undefined })}
              icon={element.locked ? Lock : LockOpen}
              label={element.locked ? "Unlock (can be moved again)" : "Lock (stops moving by mouse)"}
            />
          </div>
        </div>
      </div>

      <PanelGroup title="Position and size (mm)">
        <div className="grid grid-cols-2 gap-1.5">
          <NumberField label="X" min={L.minPosition} max={L.maxPosition} value={element.x} onChange={(x) => onChange({ x }, `x:${id}`)} />
          <NumberField label="Y" min={L.minPosition} max={L.maxPosition} value={element.y} onChange={(y) => onChange({ y }, `y:${id}`)} />
          <NumberField label="W" min={L.minSize} max={L.maxSize} value={element.width} onChange={(width) => onChange({ width }, `w:${id}`)} />
          <NumberField label="H" min={L.minSize} max={L.maxSize} value={element.height} onChange={(height) => onChange({ height }, `h:${id}`)} />
          <NumberField
            label="°"
            step={1}
            title="Rotation in degrees"
            value={element.rotation}
            onChange={(rotation) => onChange({ rotation: ((rotation % 360) + 360) % 360 }, `r:${id}`)}
          />
          <NumberField
            label="%"
            step={5}
            min={0}
            max={100}
            title="Opacity"
            value={Math.round(element.opacity * 100)}
            onChange={(percent) => onChange({ opacity: percent / 100 }, `o:${id}`)}
          />
        </div>
        {placement !== "inside" && (
          <div className={warningClass}>
            <span className="flex-1">
              {placement === "outside" ? "This element is off the page, so it will not print." : "Part of this element is off the page and will be cut."}
            </span>
            {placement === "outside" && (
              <button type="button" onClick={onMoveOntoPage} className="shrink-0 font-medium underline cursor-pointer">
                Move onto page
              </button>
            )}
          </div>
        )}
      </PanelGroup>

      {element.type === "text" && (
        <>
          <PanelGroup title="Text">
            {/* double-click on the page focuses this field */}
            <div data-text-content>
              <VariableField
                value={element.content}
                onChange={(content) => onChange({ content: content.slice(0, L.maxTextLength) } as Partial<CanvasElement>, `content:${id}`)}
                variables={variables}
                multiline
                rows={3}
                placeholder="Type text, or {{ for a variable"
                className={textareaClass}
              />
            </div>
            {element.content.length >= L.maxTextLength ? (
              <p className="text-[10px] text-red-600">Text is limited to {L.maxTextLength} characters.</p>
            ) : (
              <p className="text-[10px] text-muted">Tip: double-click text on the page to edit it here.</p>
            )}
            {textOverflow && element.type === "text" && (
              <div className={`${warningClass} flex-col`}>
                <span>
                  {element.style.overflow === "clip"
                    ? "Some text is cut off by the box."
                    : "Text is bigger than its box and runs outside it."}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    className="font-medium underline cursor-pointer"
                    title="Use the largest font size that fits the box"
                    onClick={() => {
                      const size = largestFittingFontSize(id, element.style.fontSize, L.minFontSize);
                      if (size === null) return;
                      setTextStyle({ fontSize: size });
                      if (size === L.minFontSize) showToast("Even the smallest size does not fit. Make the box bigger.", { tone: "error" });
                    }}
                  >
                    Shrink text to fit
                  </button>
                  <button
                    type="button"
                    className="font-medium underline cursor-pointer"
                    title="Keep the font size and make the box bigger"
                    onClick={() =>
                      onChange({
                        width: roundMm(Math.min(L.maxSize, Math.max(element.width, Math.ceil(textOverflow.width * 10) / 10))),
                        height: roundMm(Math.min(L.maxSize, Math.max(element.height, Math.ceil(textOverflow.height * 10) / 10))),
                      })
                    }
                  >
                    Grow box
                  </button>
                </div>
              </div>
            )}
          </PanelGroup>
          <PanelGroup title="Font">
            <SelectMenu
              label="Font"
              size="small"
              className="w-full"
              value={element.style.fontFamily}
              onChange={(fontFamily) => setTextStyle({ fontFamily: fontFamily as TextStyle["fontFamily"] })}
              options={FONT_OPTIONS}
            />
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                label="pt"
                step={1}
                min={CANVAS_LIMITS.minFontSize}
                max={CANVAS_LIMITS.maxFontSize}
                title="Font size in points"
                value={element.style.fontSize}
                onChange={(fontSize) => setTextStyle({ fontSize }, `size:${id}`)}
              />
              <SelectMenu
                label="Weight"
                size="small"
                className="w-full"
                value={String(element.style.fontWeight)}
                onChange={(weight) => setTextStyle({ fontWeight: Number(weight) as TextStyle["fontWeight"] })}
                options={WEIGHT_OPTIONS}
              />
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="flex-1 min-w-0">
                <ColorField label="Text colour" value={element.style.color} onChange={(color) => setTextStyle({ color }, `color:${id}`)} />
              </div>
              <ToggleButton active={element.style.italic} onChange={(italic) => setTextStyle({ italic })} icon={Italic} label="Italic" />
              <ToggleButton active={element.style.underline} onChange={(underline) => setTextStyle({ underline })} icon={Underline} label="Underline" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <ChoiceButtons
                value={element.style.align}
                onChange={(align) => setTextStyle({ align })}
                options={[
                  { value: "left", label: "Align left", icon: AlignLeft },
                  { value: "center", label: "Align centre", icon: AlignCenter },
                  { value: "right", label: "Align right", icon: AlignRight },
                ]}
              />
              <ChoiceButtons
                value={element.style.verticalAlign}
                onChange={(verticalAlign) => setTextStyle({ verticalAlign })}
                options={[
                  { value: "top", label: "Top", icon: AlignVerticalJustifyStart },
                  { value: "middle", label: "Middle", icon: AlignVerticalJustifyCenter },
                  { value: "bottom", label: "Bottom", icon: AlignVerticalJustifyEnd },
                ]}
              />
              <NumberField
                label="↕"
                step={0.1}
                min={0.8}
                max={3}
                title="Line height"
                value={element.style.lineHeight}
                onChange={(lineHeight) => setTextStyle({ lineHeight }, `lh:${id}`)}
              />
              <NumberField
                label="↔"
                step={0.01}
                min={-0.2}
                max={1}
                title="Letter spacing (em)"
                value={element.style.letterSpacing}
                onChange={(letterSpacing) => setTextStyle({ letterSpacing }, `ls:${id}`)}
              />
            </div>
          </PanelGroup>
          <PanelGroup title="Long text">
            <ChoiceButtons
              value={element.style.overflow}
              onChange={(overflow) => setTextStyle({ overflow })}
              options={[
                { value: "visible", label: "Show all" },
                { value: "clip", label: "Cut at box" },
              ]}
            />
          </PanelGroup>
        </>
      )}

      {element.type === "image" && (
        <PanelGroup title="Image">
          <div className="flex gap-1.5">
            {element.src.startsWith("data:") ? (
              <div className={`${panelInput} flex items-center text-muted`}>Uploaded image</div>
            ) : (
              <input
                type="text"
                value={element.src}
                placeholder="https://... or {{photo}}"
                maxLength={2000}
                onChange={(e) => onChange({ src: e.target.value } as Partial<CanvasElement>, `src:${id}`)}
                className={panelInput}
              />
            )}
            <label className="h-7 px-2 inline-flex items-center border border-theme bg-surface hover:bg-surface-subtle rounded-md text-primary cursor-pointer shrink-0">
              Upload
              <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={handleImageFile} className="hidden" />
            </label>
            {element.src && (
              <button
                type="button"
                onClick={() => onChange({ src: "" } as Partial<CanvasElement>)}
                className="w-7 h-7 shrink-0 inline-flex items-center justify-center rounded-md text-muted hover:text-primary cursor-pointer"
                title="Remove image"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {element.src && !element.src.startsWith("data:") && !IMAGE_VARIABLE.test(element.src.trim()) && !safeImageUrl(element.src) && (
            <p className="text-[10px] text-red-600">Use an https:// link or one {"{{variable}}"}.</p>
          )}
          <p className="text-[10px] text-muted">Upload under 100 KB, or a {"{{variable}}"} for a different photo per row.</p>
          <div className="grid grid-cols-2 gap-1.5">
            <ChoiceButtons
              value={element.fit}
              onChange={(fit) => onChange({ fit } as Partial<CanvasElement>)}
              options={[
                { value: "contain", label: "Fit" },
                { value: "cover", label: "Fill" },
              ]}
            />
            <NumberField
              label="◜"
              min={0}
              title="Corner radius (mm)"
              value={element.cornerRadius}
              onChange={(cornerRadius) => onChange({ cornerRadius } as Partial<CanvasElement>, `radius:${id}`)}
            />
          </div>
        </PanelGroup>
      )}

      {(element.type === "rectangle" || element.type === "ellipse") && (
        <PanelGroup title="Fill and border">
          <ColorField label="Fill" allowNone value={element.style.fill} onChange={(fill) => setShapeStyle({ fill }, `fill:${id}`)} />
          <div className="grid grid-cols-[minmax(0,1fr)_4.5rem] gap-1.5">
            <ColorField
              label="Border"
              allowNone
              value={element.style.borderColor}
              onChange={(borderColor) => setShapeStyle({ borderColor }, `border:${id}`)}
            />
            <NumberField
              label="pt"
              min={0}
              max={CANVAS_LIMITS.maxBorderWidth}
              title="Border width in points"
              value={element.style.borderWidth}
              onChange={(borderWidth) => setShapeStyle({ borderWidth }, `bw:${id}`)}
            />
          </div>
          {element.type === "rectangle" && (
            <NumberField
              label="◜"
              min={0}
              title="Corner radius (mm)"
              value={element.style.cornerRadius}
              onChange={(cornerRadius) => setShapeStyle({ cornerRadius }, `radius:${id}`)}
            />
          )}
        </PanelGroup>
      )}

      {element.type === "line" && (
        <PanelGroup title="Line">
          <div className="grid grid-cols-[minmax(0,1fr)_4.5rem] gap-1.5">
            <ColorField label="Line colour" value={element.color} onChange={(color) => onChange({ color } as Partial<CanvasElement>, `color:${id}`)} />
            <NumberField
              label="pt"
              step={0.25}
              min={0.25}
              max={CANVAS_LIMITS.maxLineThickness}
              title="Thickness in points"
              value={element.thickness}
              onChange={(thickness) => onChange({ thickness } as Partial<CanvasElement>, `thick:${id}`)}
            />
          </div>
          <ChoiceButtons
            value={element.dashed ? "dashed" : "solid"}
            onChange={(style) => onChange({ dashed: style === "dashed" } as Partial<CanvasElement>)}
            options={[
              { value: "solid", label: "Solid" },
              { value: "dashed", label: "Dashed" },
            ]}
          />
        </PanelGroup>
      )}

      {(element.type === "qr_code" || element.type === "barcode") && (
        <PanelGroup title={element.type === "qr_code" ? "QR code" : "Barcode"}>
          <div className={panelLabel}>{element.type === "qr_code" ? "Link or text inside the code" : "Value (Code 128)"}</div>
          <VariableField
            value={element.value}
            onChange={(value) => onChange({ value: value.slice(0, MAX_CODE_VALUE[element.type]) } as Partial<CanvasElement>, `value:${id}`)}
            variables={variables}
            placeholder={element.type === "qr_code" ? "https://example.com/{{id}}" : "{{order_no}}"}
            className={panelInput}
          />
          <ColorField label="Code colour" value={element.color} onChange={(color) => onChange({ color } as Partial<CanvasElement>, `color:${id}`)} />
          {element.type === "qr_code" && (
            <ColorField
              label="Background"
              value={element.background}
              onChange={(background) => onChange({ background } as Partial<CanvasElement>, `bg:${id}`)}
            />
          )}
        </PanelGroup>
      )}

      <PanelGroup title="Show only when">
        <SelectMenu
          label="Show only when"
          size="small"
          className="w-full"
          value={element.showWhen || ""}
          onChange={(name) => onChange({ showWhen: name || undefined })}
          options={[{ value: "", label: "Always" }, ...variables.map((name) => ({ value: name, label: `${name} has a value` }))]}
        />
      </PanelGroup>
    </div>
  );
}

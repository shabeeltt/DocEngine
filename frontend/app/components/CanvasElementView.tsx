"use client";

import { memo, useEffect, useMemo, useState } from "react";
import { ImageIcon } from "lucide-react";
import QRCode from "qrcode";
import type { CanvasElement } from "../utils/canvasTypes";
import {
  elementBoxStyle,
  lineStyle,
  pictureStyle,
  shapeStyle,
  textContentStyle,
  textFrameStyle,
  toReactStyle,
} from "../utils/canvasElementStyles";
import { canvasBarcodeDataUrl, isElementShown } from "../utils/canvasCompiler";
import { interpolateRawText, safeImageUrl } from "../utils/templateCompiler";
import type { TemplateData } from "../utils/templateTypes";

interface CanvasElementViewProps {
  element: CanvasElement;
  data: TemplateData;
}

// qr codes are drawn at one fixed size in the editor, so resizing does not redraw them every frame
const qrCache = new Map<string, string>();

function useQrCode(value: string, color: string, background: string): string {
  const key = `${color}|${background}|${value}`;
  const [, setReady] = useState(0);
  useEffect(() => {
    if (qrCache.has(key)) return;
    let cancelled = false;
    QRCode.toDataURL(value || " ", { width: 512, margin: 0, color: { dark: color, light: background } })
      .then((url) => {
        qrCache.set(key, url);
        if (!cancelled) setReady((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [key, value, color, background]);
  return qrCache.get(key) || "";
}

function QrCodeImage({ value, color, background }: { value: string; color: string; background: string }) {
  const src = useQrCode(value, color, background);
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" draggable={false} style={toReactStyle(pictureStyle("contain"))} />;
}

function BarcodeImage({ value, color }: { value: string; color: string }) {
  const src = useMemo(() => canvasBarcodeDataUrl(value, color), [value, color]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" draggable={false} style={toReactStyle(pictureStyle("fill"))} />;
}

// one element on the page, drawn with the same css the pdf uses. images ignore the mouse so they cannot be dragged out.
function CanvasElementView({ element, data }: CanvasElementViewProps) {
  const box = toReactStyle(elementBoxStyle(element));
  const hidden = !isElementShown(element, data);
  const common = {
    "data-element-id": element.id,
    className: `${hidden ? "opacity-35" : ""} ${element.locked ? "pointer-events-none" : ""}`,
  };

  switch (element.type) {
    case "text":
      return (
        <div {...common} style={{ ...box, ...toReactStyle(textFrameStyle(element)) }}>
          <div style={toReactStyle(textContentStyle(element))}>{interpolateRawText(element.content, data)}</div>
        </div>
      );
    case "image": {
      const src = safeImageUrl(interpolateRawText(element.src, data));
      return (
        <div {...common} style={box}>
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="" draggable={false} style={toReactStyle(pictureStyle(element.fit, element.cornerRadius))} />
          ) : (
            // editor only placeholder, an image without a source is left out of the pdf
            <div className="w-full h-full flex items-center justify-center border border-dashed border-[#B8B8B4] bg-[#F1F1F0]/60 text-[#526384]">
              <ImageIcon className="w-4 h-4" />
            </div>
          )}
        </div>
      );
    }
    case "rectangle":
    case "ellipse":
      return (
        <div {...common} style={box}>
          <div style={toReactStyle(shapeStyle(element.style, element.type === "ellipse"))} />
        </div>
      );
    case "line":
      return (
        <div {...common} style={box}>
          <div style={toReactStyle(lineStyle(element))} />
        </div>
      );
    case "qr_code":
      return (
        <div {...common} style={box}>
          <QrCodeImage value={interpolateRawText(element.value, data)} color={element.color} background={element.background} />
        </div>
      );
    case "barcode":
      return (
        <div {...common} style={box}>
          <BarcodeImage value={interpolateRawText(element.value, data)} color={element.color} />
        </div>
      );
  }
}

// only the element that changed draws again while another one is dragged
export default memo(CanvasElementView);

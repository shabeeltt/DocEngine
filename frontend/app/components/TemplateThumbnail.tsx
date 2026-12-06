import SectionPreview from "./SectionPreview";
import CanvasElementView from "./CanvasElementView";
import { isSectionShown } from "../utils/templateCompiler";
import { isElementShown } from "../utils/canvasCompiler";
import { canvasPageSize } from "../utils/canvasTypes";
import { PIXELS_PER_MM } from "../utils/canvasGeometry";
import type { TemplateModel } from "../utils/templateTypes";

interface TemplateThumbnailProps {
  template: TemplateModel;
  // width of the picture in pixels, small by default
  width?: number;
}

// tiny picture of the page, drawn with the same preview the editor uses and shrunk to fit
export default function TemplateThumbnail({ template, width }: TemplateThumbnailProps) {
  const landscape = template.orientation === "landscape";
  const data = template.sampleData || {};

  if (template.layout === "canvas") {
    // free designs: the real page in millimetres, scaled down
    const page = canvasPageSize(template.pageSize, template.orientation);
    const pageWidth = page.width * PIXELS_PER_MM;
    const boxWidth = width || (landscape ? 80 : 56);
    const scale = boxWidth / pageWidth;
    return (
      <div
        aria-hidden="true"
        className="shrink-0 rounded border border-theme overflow-hidden pointer-events-none select-none relative"
        style={{ width: boxWidth, height: Math.round(page.height * PIXELS_PER_MM * scale), background: template.background || "#FFFFFF" }}
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{ width: `${page.width}mm`, height: `${page.height}mm`, transform: `scale(${scale})` }}
        >
          {(template.elements || [])
            .filter((element) => isElementShown(element, data))
            .map((element) => (
              <CanvasElementView key={element.id} element={element} data={data} />
            ))}
        </div>
      </div>
    );
  }

  const primaryColor = template.primaryColor || "#2A3B5F";
  const accentColor = template.accentColor || "#D98F56";
  const pageWidth = landscape ? 1020 : 720;
  const pageHeight = landscape ? 720 : 1018;
  const boxWidth = width || (landscape ? 80 : 56);
  const scale = boxWidth / pageWidth;

  return (
    <div
      aria-hidden="true"
      className="shrink-0 rounded border border-theme bg-white overflow-hidden pointer-events-none select-none"
      style={{ width: boxWidth, height: Math.round(pageHeight * scale) }}
    >
      <div className="p-10 space-y-6" style={{ width: pageWidth, zoom: scale, color: primaryColor }}>
        {template.sections.filter((section) => isSectionShown(section, data)).map((section) => (
          <SectionPreview
            key={section.id}
            section={section}
            data={data}
            primaryColor={primaryColor}
            accentColor={accentColor}
          />
        ))}
      </div>
    </div>
  );
}

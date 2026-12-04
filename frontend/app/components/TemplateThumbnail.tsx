import SectionPreview from "./SectionPreview";
import { isSectionShown } from "../utils/templateCompiler";
import { TemplateSection, TemplateData } from "../utils/templateTypes";

interface TemplateThumbnailProps {
  sections: TemplateSection[];
  data: TemplateData;
  primaryColor: string;
  accentColor: string;
  landscape: boolean;
  // width of the picture in pixels, small by default
  width?: number;
}

// tiny picture of the page, drawn with the same preview the editor uses and shrunk with css zoom
export default function TemplateThumbnail({ sections, data, primaryColor, accentColor, landscape, width }: TemplateThumbnailProps) {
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
        {sections.filter((section) => isSectionShown(section, data)).map((section) => (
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

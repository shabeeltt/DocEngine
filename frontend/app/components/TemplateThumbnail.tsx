import SectionPreview from "./SectionPreview";
import { TemplateSection, TemplateData } from "../utils/templateTypes";

interface TemplateThumbnailProps {
  sections: TemplateSection[];
  data: TemplateData;
  primaryColor: string;
  accentColor: string;
  landscape: boolean;
}

// tiny picture of the page, drawn with the same preview the editor uses and shrunk with css zoom
export default function TemplateThumbnail({ sections, data, primaryColor, accentColor, landscape }: TemplateThumbnailProps) {
  const pageWidth = landscape ? 1020 : 720;
  const pageHeight = landscape ? 720 : 1018;
  const boxWidth = landscape ? 80 : 56;
  const scale = boxWidth / pageWidth;

  return (
    <div
      aria-hidden="true"
      className="shrink-0 rounded border border-theme bg-white overflow-hidden pointer-events-none select-none"
      style={{ width: boxWidth, height: Math.round(pageHeight * scale) }}
    >
      <div className="p-10 space-y-6" style={{ width: pageWidth, zoom: scale, color: primaryColor }}>
        {sections.map((section) => (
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

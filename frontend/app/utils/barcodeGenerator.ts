// pure typescript code 128-b barcode generator producing vector svg and data urls
// standard code 128 patterns for ascii characters 32 (space) to 126 (~)

const CODE128_PATTERNS: number[] = [
  212222, 222122, 222221, 121223, 121322, 131222, 122213, 122312, 132212, 221213, // 0-9
  221312, 231212, 112232, 122132, 122231, 113222, 123122, 123221, 223211, 221132, // 10-19
  221231, 213212, 223112, 312131, 311222, 321122, 321221, 312212, 322112, 322211, // 20-29
  212123, 212321, 232121, 111323, 131123, 131321, 112313, 132113, 132311, 211313, // 30-39
  231113, 231311, 112133, 112331, 132131, 113123, 113321, 133121, 313121, 211331, // 40-49
  231131, 213113, 213311, 213131, 311123, 311321, 331121, 312113, 312311, 332111, // 50-59
  314111, 221411, 431111, 111224, 111422, 121124, 121421, 141122, 141221, 112214, // 60-69
  112412, 122114, 122411, 142112, 142211, 241211, 221114, 413111, 241112, 134111, // 70-79
  111242, 121142, 121241, 114212, 124112, 124211, 411212, 421112, 421211, 212141, // 80-89
  214121, 412121, 111143, 111341, 131141, 114113, 114311, 411113, 411311, 113141, // 90-99
  114131, 311141, 411131, 211412, 211214, 211232, 2331112, // 100-106 (106 is stop)
];

const START_CODE_B = 104;
const STOP_CODE = 106;

// generates an svg barcode string for code 128
export function generateBarcodeSvg(
  text: string,
  options?: {
    height?: number;
    barColor?: string;
    showText?: boolean;
    textColor?: string;
  }
): string {
  const safeText = (text || "DOC-2026").trim();
  const height = options?.height || 54;
  const barColor = options?.barColor || "#2A3B5F";
  const showText = options?.showText ?? true;
  const textColor = options?.textColor || "#526384";

  // convert characters to code 128-b symbol values
  const symbolValues: number[] = [];
  for (let i = 0; i < safeText.length; i++) {
    const code = safeText.charCodeAt(i);
    // standard ascii 32 (space) to 126 (~) maps to code 0 to 94
    if (code >= 32 && code <= 126) {
      symbolValues.push(code - 32);
    } else {
      symbolValues.push(63 - 32); // fallback to '?' for unsupported characters
    }
  }

  // calculate checksum
  let checksum = START_CODE_B;
  symbolValues.forEach((val, idx) => {
    checksum += val * (idx + 1);
  });
  const checkValue = checksum % 103;

  // assemble complete symbol sequence: start + characters + checksum + stop
  const fullSymbols = [START_CODE_B, ...symbolValues, checkValue, STOP_CODE];

  // render bar patterns
  const widths: number[] = [];
  fullSymbols.forEach((sym) => {
    const pattern = CODE128_PATTERNS[sym];
    const strPattern = String(pattern);
    for (let i = 0; i < strPattern.length; i++) {
      widths.push(parseInt(strPattern[i], 10));
    }
  });

  const totalModuleWidth = widths.reduce((acc, w) => acc + w, 0);
  const quietZone = 10;
  const viewBoxWidth = totalModuleWidth + quietZone * 2;
  const barHeight = showText ? height - 16 : height;

  let currentX = quietZone;
  let isBar = true;
  const rects: string[] = [];

  for (let i = 0; i < widths.length; i++) {
    const w = widths[i];
    if (isBar) {
      rects.push(`<rect x="${currentX}" y="2" width="${w}" height="${barHeight}" fill="${barColor}" />`);
    }
    currentX += w;
    isBar = !isBar;
  }

  const textElement = showText
    ? `<text x="${viewBoxWidth / 2}" y="${height}" text-anchor="middle" font-family="monospace" font-size="10" fill="${textColor}">${escapeHtml(safeText)}</text>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBoxWidth} ${height + 2}" width="100%" height="${height + 2}" style="max-width: 280px; display: block;">${rects.join("")}${textElement}</svg>`;
}

// converts generated barcode svg to a browser-compatible base64 data url
export function generateBarcodeDataUrl(
  text: string,
  options?: {
    height?: number;
    barColor?: string;
    showText?: boolean;
    textColor?: string;
  }
): string {
  const svg = generateBarcodeSvg(text, options);
  if (typeof window !== "undefined" && typeof window.btoa === "function") {
    return `data:image/svg+xml;base64,${window.btoa(unescape(encodeURIComponent(svg)))}`;
  }
  // node environment fallback
  const base64 = Buffer.from(svg).toString("base64");
  return `data:image/svg+xml;base64,${base64}`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


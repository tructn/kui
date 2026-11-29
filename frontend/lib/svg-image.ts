const SVG_NS = "http://www.w3.org/2000/svg";

/** Look-affecting properties copied onto each element, since the picture is drawn without the page's CSS. */
const PAINT_PROPERTIES = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "text-anchor",
  "dominant-baseline",
];

/** The longest side of the picture, in pixels: a window stretched across screens can't ask for gigabytes. */
const MAX_SIDE = 8192;

/**
 * Draws a chart's SVG as a PNG, returned as base64 without a `data:` prefix. Charts take their
 * colours from CSS variables, so each element's resolved paint is written onto a copy first;
 * otherwise the picture would come out black.
 */
export async function svgToPng(svg: SVGSVGElement, background: string, scale = 2): Promise<string> {
  const { width, height } = svg.getBoundingClientRect();
  if (width < 1 || height < 1) throw new Error("There is no chart to export");
  const factor = Math.min(scale, MAX_SIDE / Math.max(width, height));

  const copy = svg.cloneNode(true) as SVGSVGElement;
  inlinePaint(svg, copy);
  copy.setAttribute("xmlns", SVG_NS);
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  const markup = new XMLSerializer().serializeToString(copy);

  const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * factor);
  canvas.height = Math.round(height * factor);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This window can't draw the chart image");
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png").slice("data:image/png;base64,".length);
}

function inlinePaint(source: Element, target: Element) {
  const style = getComputedStyle(source);
  for (const property of PAINT_PROPERTIES) {
    (target as SVGElement).style.setProperty(property, style.getPropertyValue(property));
  }
  // Both trees have the same shape, so children pair up by position.
  for (let i = 0; i < source.children.length; i++) {
    const child = target.children[i];
    if (child) inlinePaint(source.children[i], child);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not draw the chart image"));
    image.src = src;
  });
}

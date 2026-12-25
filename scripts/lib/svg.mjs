import { FONTS } from "./tokens.mjs";

export const escape = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function text(x, y, content, { size = 14, fill, weight = 400, anchor, font = "body", tabular = false } = {}) {
  const attributes = [`x="${x}" y="${y}" font-size="${size}" fill="${fill}"`];
  if (weight !== 400) attributes.push(`font-weight="${weight}"`);
  if (anchor) attributes.push(`text-anchor="${anchor}"`);
  if (font !== "body") attributes.push(`font-family="${FONTS[font]}"`);
  if (tabular) attributes.push(`style="font-variant-numeric:tabular-nums"`);
  return `<text ${attributes.join(" ")}>${escape(content)}</text>`;
}

export const rect = (x, y, width, height, { fill = "none", stroke, radius = 6 } = {}) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"${stroke ? ` stroke="${stroke}"` : ""}/>`;

export const line = (d, stroke) => `<path d="${d}" fill="none" stroke="${stroke}"/>`;

export const document = (width, height, label, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escape(label)}" font-family="${FONTS.body}">${body}</svg>\n`;

// Superficie con borde de 1 px, alineado a la cuadrícula de píxeles.
export const panel = (width, height, theme, radius = 8) =>
  rect(0.5, 0.5, width - 1, height - 1, { fill: theme.surface, stroke: theme.border, radius });

const MONO_RATIO = 0.62; // ancho de un carácter monoespaciado respecto a su tamaño
export const monoWidth = (value, size) => value.length * size * MONO_RATIO;

export function chips(x, y, labels, theme, { size = 12, height = 24 } = {}) {
  let cursor = x;
  return labels.map((label) => {
    const width = Math.round(monoWidth(label, size) + 16);
    const chip = rect(cursor + 0.5, y + 0.5, width, height, { fill: theme.elevated, stroke: theme.border })
      + text(cursor + 0.5 + width / 2, y + height / 2 + 4.5, label, { size, fill: theme.text, anchor: "middle", font: "mono" });
    cursor += width + 8;
    return chip;
  }).join("");
}

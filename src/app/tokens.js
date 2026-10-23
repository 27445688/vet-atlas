// The iOS app's two colour themes. Keys are the website's CSS variable names (--bg, --ink …), so
// shared renderers and the charts (src/charts.js reads them) work unchanged. Dark keeps the website's
// pure black; light is new. Every text colour reaches 4.5:1 against the background and the cards
// (tests/app-core.test.mjs). The 3D stage stays dark in both: the models are lit for a black room.
export const TOKENS = {
  dark: {
    bg: '#000000', surface: 'rgba(255,255,255,0.04)', 'surface-2': 'rgba(255,255,255,0.07)',
    ink: '#ffffff', 'ink-2': 'rgba(255,255,255,0.74)', muted: 'rgba(255,255,255,0.6)', faint: 'rgba(255,255,255,0.5)',
    line: 'rgba(255,255,255,0.08)', 'line-2': 'rgba(255,255,255,0.16)',
    signal: '#9be7d2', critical: '#ff7a6e', 'critical-soft': 'rgba(255,122,110,0.14)', warning: '#f4c062', 'warning-soft': 'rgba(244,192,98,0.14)',
    dog: '#6aa8f5', cat: '#f59a6a',
    glass: 'rgba(22,22,22,0.55)', 'glass-line': 'rgba(255,255,255,0.14)', 'glass-hi': 'rgba(255,255,255,0.22)', shadow: 'rgba(0,0,0,0.6)', tip: 'rgba(18,18,18,0.94)', stage: '#060709',
    accent: '#ffffff', 'on-accent': '#000000',
  },
  light: {
    bg: '#f6f6f4', surface: '#ffffff', 'surface-2': 'rgba(0,0,0,0.04)',
    ink: '#0b0b0c', 'ink-2': 'rgba(0,0,0,0.74)', muted: 'rgba(0,0,0,0.6)', faint: 'rgba(0,0,0,0.55)',
    line: 'rgba(0,0,0,0.08)', 'line-2': 'rgba(0,0,0,0.14)',
    signal: '#127060', critical: '#b3261e', 'critical-soft': 'rgba(179,38,30,0.1)', warning: '#8a5a00', 'warning-soft': 'rgba(138,90,0,0.08)',
    dog: '#1f5fbf', cat: '#a8501c',
    glass: 'rgba(255,255,255,0.62)', 'glass-line': 'rgba(0,0,0,0.08)', 'glass-hi': 'rgba(255,255,255,0.9)', shadow: 'rgba(0,0,0,0.14)', tip: 'rgba(255,255,255,0.97)', stage: '#060709',
    accent: '#0b0b0c', 'on-accent': '#ffffff',
  },
};

const parse = (c) => {
  const s = String(c).trim();
  let m = s.match(/^#([0-9a-f]{6})$/i);
  if (m) { const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, 1]; }
  m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
  if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
  throw new Error(`colour ${c}`);
};
const hex = (r, g, b) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
// A colour (possibly translucent) laid over an opaque base → opaque #rrggbb.
export function over(color, base) {
  const [r, g, b, a] = parse(color), [R, G, B] = parse(base);
  return hex(r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a));
}
const lum = (c) => {
  const [r, g, b] = parse(c).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// WCAG contrast ratio of two opaque colours.
export function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

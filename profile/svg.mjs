import { readFile } from 'node:fs/promises';
import * as icons from 'simple-icons';
import subsetFont from 'subset-font';

const MOTION_TIME_SCALE = 0.65;

export const themes = {
  light: {
    card: '#F9F5FF', border: '#DED1F1', text: '#281B3D', muted: '#624A82',
    levels: ['#EDE4F7', '#DCC7F5', '#BE92EB', '#9A50D1', '#7134AB'],
    categories: ['#7837BA', '#9A58D9', '#BC8CE9', '#6145A5', '#D2AFEF', '#8671BB'],
    accent: '#6F399F', shine: '#FBF5FF',
    glyph: { core: '#B979F0', mid: '#9350D6', strong: '#7033B1', glow: 0.36 }
  },
  dark: {
    card: '#110c1c', border: '#2e2345', text: '#f3f0fa', muted: '#b794f4',
    levels: ['#1c162b', '#382052', '#63328D', '#a855f7', '#d8b4fe'],
    categories: ['#c084fc', '#8B5CF6', '#d8b4fe', '#A67BDF', '#7553AF', '#E8D9FA'],
    accent: '#b794f4', shine: '#f3f0fa',
    glyph: { core: '#EBD4FF', mid: '#c084fc', strong: '#a855f7', glow: 0.78 }
  }
};

const XML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escape = value => String(value).replace(/[&<>"']/g, char => XML_ENTITIES[char]);
export const list = (length, draw) => Array.from({ length }, (_, index) => draw(index)).join('');
export const rect = (x, y, width, height, radius, fill, attributes = '') =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}" ${attributes}/>`;
export const square = (x, y, size, fill, attributes = '') =>
  rect(x, y, size, size, Math.min(4, size / 5), fill, attributes);
export const path = (d, fill, attributes = '') => `<path d="${d}" fill="${fill}" ${attributes}/>`;
export const line = (x1, y1, x2, y2, color) =>
  `<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${color}" stroke-width="2"/>`;
export const motion = (markup, delay = 0, type = 'pop') =>
  `<g class="motion ${type}" style="--delay:${Math.round(delay * MOTION_TIME_SCALE)}ms">${markup}</g>`;

export function icon(slug, x, y, size, color) {
  const match = Object.values(icons).find(entry => entry.slug === slug);
  const shape = match
    ? path(match.path, color)
    : path('M9 6 3 12l6 6m6-12 6 6-6 6', 'none', `stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`);
  return `<g transform="translate(${x} ${y}) scale(${size / 24})">${shape}</g>`;
}

export function limit(value, max) {
  const chars = [...String(value)];
  return chars.length <= max ? value : chars.slice(0, max - 1).join('') + '…';
}

export function wrap(value, max, maxLines) {
  const lines = [];
  for (const word of value.trim().split(/\s+/)) {
    const previous = lines.at(-1);
    if (previous && [...`${previous} ${word}`].length <= max) lines[lines.length - 1] += ` ${word}`;
    else lines.push(word);
  }
  if (lines.length > maxLines) lines[maxLines - 1] += '…';
  return lines.slice(0, maxLines).map(line => limit(line, max));
}

const fontCss = await readFile(new URL('../node_modules/@fontsource/jetbrains-mono/500.css', import.meta.url), 'utf8');
const fontSources = [...fontCss.matchAll(/src: url\(\.\/files\/([^)]+\.woff2)\)[^;]*;\s*unicode-range: ([^;]+);/g)]
  .map(([, file, range]) => ({
    file,
    ranges: range.split(', ').map(part => part.slice(2).split('-').map(code => parseInt(code, 16)))
  })).reverse();
const fontBuffers = new Map();

async function embeddedFont(characters) {
  const css = [];
  for (const source of fontSources) {
    const supported = [...characters].filter(char => {
      const code = char.codePointAt(0);
      return source.ranges.some(([first, last = first]) => code >= first && code <= last);
    });
    if (!supported.length) continue;
    for (const char of supported) characters.delete(char);
    if (!fontBuffers.has(source.file)) {
      fontBuffers.set(source.file, readFile(new URL(`../node_modules/@fontsource/jetbrains-mono/files/${source.file}`, import.meta.url)));
    }
    const font = await subsetFont(await fontBuffers.get(source.file), supported.sort().join(''), { targetFormat: 'woff2' });
    const range = supported.map(char => `U+${char.codePointAt(0).toString(16)}`).join(',');
    css.push(`@font-face{font-family:JetBrains;src:url(data:font/woff2;base64,${font.toString('base64')}) format('woff2');unicode-range:${range};font-weight:500}`);
  }
  return css.join('\n');
}

const animation = String.raw`
.motion{transform-box:fill-box;transform-origin:center;animation:pop var(--cycle) both infinite;animation-delay:var(--delay)}
.fade{animation-name:fade}.drop{animation-name:drop}.flip{animation-name:flip}.branch{animation-name:branch}
.noise{animation-name:noise}.sweep{opacity:0;animation-name:sweep}
.portrait-cover{opacity:0;animation-name:portrait-cover}
@keyframes pop{0%{opacity:0;transform:scale(.6)}7%,86%{opacity:1;transform:none}90%,100%{opacity:0;transform:scale(.82)}}
@keyframes fade{0%{opacity:0}7%,86%{opacity:1}90%,100%{opacity:0}}
@keyframes drop{0%{opacity:0;transform:translateY(-22px)}8%,86%{opacity:1;transform:none}90%,100%{opacity:0}}
@keyframes flip{0%{opacity:0;transform:scaleX(.08)}9%,86%{opacity:1;transform:none}90%,100%{opacity:0;transform:scaleX(.08)}}
@keyframes branch{0%{opacity:0;transform:scaleY(0)}11%,86%{opacity:1;transform:none}90%,100%{opacity:0}}
.branch{transform-origin:top}
@keyframes noise{0%,5%{opacity:.8}25%,85%{opacity:0}92%,100%{opacity:.8}}
@keyframes sweep{0%,28%{opacity:0;transform:translateX(-140px)}31%{opacity:.75}49%{opacity:.75}52%,100%{opacity:0;transform:translateX(var(--travel))}}
@keyframes portrait-cover{0%{opacity:1}6%,86%{opacity:0}93%,100%{opacity:1}}
@media(prefers-reduced-motion:reduce){.motion{animation:none}.noise,.sweep{opacity:0}}
`;

export function canvas(width, height, theme, title, duration = 12) {
  const characters = new Set();
  const cycleSeconds = (duration * MOTION_TIME_SCALE).toFixed(2);
  const label = (value, x, y, { size = 24, fill = theme.text, weight = 500, anchor = 'start', spacing = 0 } = {}) => {
    for (const char of String(value)) characters.add(char);
    return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${spacing}">${escape(value)}</text>`;
  };
  const kicker = (value, x = 36, y = 44) => label(value, x, y,
    { size: 18, fill: theme.accent, weight: 700, spacing: 1.8 });
  const heading = (value, x = 36, y = 86) => label(value, x, y, { size: 34, weight: 700 });
  const detail = (value, x, y, size = 22) => label(value, x, y, { size, fill: theme.muted });

  async function finish(body) {
    const background = rect(1, 1, width - 2, height - 2, 24, theme.card, `stroke="${theme.border}" stroke-width="2"`);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title">
<title id="title">${escape(title)}</title>
<style>
${await embeddedFont(characters)}
svg{--cycle:${cycleSeconds}s}text{font-family:JetBrains,monospace}
${animation}
</style>
${background}
${body}
</svg>
`;
  }

  return { label, kicker, heading, detail, finish };
}

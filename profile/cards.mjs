import { createHash } from 'node:crypto';
import { canvas, icon, limit, line, list, motion, path, rect, square, wrap } from './svg.mjs';
import { streaks } from './data.mjs';

const PIXELS = {
  A:'0E11111F111111', B:'1E11111E11111E', C:'0F10101010100F', D:'1E11111111111E',
  E:'1F10101E10101F', F:'1F10101E101010', G:'0F10101711110F', H:'1111111F111111',
  I:'1F04040404041F', J:'0702020212120C', K:'11121418141211', L:'1010101010101F',
  M:'111B1515111111', N:'11191513111111', O:'0E11111111110E', P:'1E11111E101010',
  Q:'0E11111115120D', R:'1E11111E141211', S:'0F10100E01011E', T:'1F040404040404',
  U:'1111111111110E', V:'11111111110A04', W:'11111115151B11', X:'11110A040A1111',
  Y:'11110A04040404', Z:'1F01020408101F', '0':'0E11131519110E', '1':'040C040404040E',
  '2':'0E11010204081F', '3':'1E01010E01011E', '4':'02060A121F0202', '5':'1F10101E01011E',
  '6':'0E10101E11110E', '7':'1F010204080808', '8':'0E11110E11110E', '9':'0E11110F01010E',
  '-':'0000001F000000', ' ':'00000000000000'
};
const format = new Intl.NumberFormat('en-US');
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const monthDate = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const levelByName = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];

function pixelsFor(value) {
  const glyphs = [...value.normalize('NFD').replace(/\p{Mark}/gu, '').toUpperCase()];
  if (!glyphs.length || glyphs.length > 8 || glyphs.some(glyph => !PIXELS[glyph])) {
    throw new Error('The pixel name needs 1–8 supported letters, digits, spaces, or hyphens.');
  }
  const width = glyphs.length * 6 - 1;
  const cells = glyphs.flatMap((glyph, index) =>
    PIXELS[glyph].match(/../g).flatMap((row, y) =>
      [0, 1, 2, 3, 4].filter(x => parseInt(row, 16) & 1 << (4 - x)).map(x => [index * 6 + x, y])
    )
  );
  return { width, cells };
}

function portraitGrid(image, theme, initials) {
  const x = 40;
  const y = 36;
  const cells = 40;
  const step = 8;
  const size = cells * step;
  const frame = rect(x - 13, y - 13, size + 26, size + 26, 14, theme.levels[0],
    `stroke="${theme.border}" stroke-width="2"`);
  const clip = `<defs><clipPath id="portrait-frame">${rect(x, y, size, size, 3, '#fff')}</clipPath></defs>`;
  const grid = path(list(cells - 1, index => {
    const offset = (index + 1) * step;
    return `M${x + offset} ${y}v${size}M${x} ${y + offset}h${size}`;
  }), 'none', 'stroke="#241734" stroke-width=".92" stroke-opacity=".86"');

  const bands = Array(24).fill('');
  if (image) {
    for (let row = 0; row < cells; row++) {
      for (let column = 0; column < cells; column++) {
        const band = Math.floor((row + column) * bands.length / (2 * cells - 1));
        bands[band] += `M${x + column * step} ${y + row * step}h${step}v${step}h-${step}z`;
      }
    }
  }
  const artwork = image
    ? `<image x="${x}" y="${y}" width="${size}" height="${size}" href="${image}" preserveAspectRatio="xMidYMid slice"/>` +
      bands.map((band, index) => motion(path(band, theme.levels[0]), index * 42, 'portrait-cover')).join('')
    : initials;
  return frame + clip + `<g clip-path="url(#portrait-frame)">${artwork}${grid}</g>`;
}

export function header(config, portrait, theme) {
  const { label, kicker, detail, finish } = canvas(1280, 392, theme, `${config.name} · @${config.username}`, 13);
  const { width, cells } = pixelsFor(config.name);
  const left = 436;
  const pitch = Math.min(21, Math.floor(788 / Math.max(width, 28)));
  const columns = Math.floor(788 / pitch);
  const nameTop = 89;
  const backdrop = list(columns * 8, index => {
    const x = left + index % columns * pitch;
    const y = nameTop + Math.floor(index / columns) * pitch;
    return square(x, y, pitch - 3, theme.levels[0]);
  });
  const noise = motion(list(columns * 8, index => {
    const seed = (index * 31 + Math.floor(index / 9) * 13) % 37;
    if (seed > 18) return '';
    const x = left + index % columns * pitch;
    const y = nameTop + Math.floor(index / columns) * pitch;
    return square(x, y, pitch - 3, theme.levels[1 + seed % 4]);
  }), 0, 'noise');
  const glyphSquare = (x, y, fill) => square(left + x * pitch, nameTop + y * pitch, pitch - 3, fill);
  const glyphs = cells.map(([x, y]) => motion(glyphSquare(x, y, y % 4 === 0 ? 'url(#glyph-violet)' : 'url(#glyph-lavender)'),
    460 + x / width * 880 + y * 22)).join('');
  const glyphDefinitions = `<defs>
    <radialGradient id="glyph-violet"><stop stop-color="${theme.glyph.mid}"/><stop offset="1" stop-color="${theme.glyph.strong}"/></radialGradient>
    <radialGradient id="glyph-lavender"><stop stop-color="${theme.glyph.core}"/><stop offset="1" stop-color="${theme.glyph.mid}"/></radialGradient>
    <filter id="glyph-glow" x="-15%" y="-25%" width="130%" height="150%">
      <feGaussianBlur stdDeviation="6" result="blur"/>
      <feComponentTransfer in="blur" result="halo"><feFuncA type="linear" slope="${theme.glyph.glow}"/></feComponentTransfer>
      <feMerge><feMergeNode in="halo"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <clipPath id="name-shape">${cells.map(([x, y]) => glyphSquare(x, y, '#fff')).join('')}</clipPath>
    <linearGradient id="highlight"><stop offset="0" stop-color="${theme.shine}" stop-opacity="0"/><stop offset=".5" stop-color="${theme.shine}"/><stop offset="1" stop-color="${theme.shine}" stop-opacity="0"/></linearGradient>
  </defs>`;
  const sweep = `<g clip-path="url(#name-shape)">${rect(left, nameTop, 120, pitch * 7, 0, 'url(#highlight)', `class="motion sweep" style="--travel:${width * pitch + 120}px"`)}</g>`;

  const initials = portrait ? '' : motion(label(config.name, 200, 220, { size: 74, anchor: 'middle', weight: 700 }), 320);
  const description = wrap(config.role, 52, 2).map((row, index) =>
    row ? label(row, left, 303 + index * 30, { size: 27 }) : '').join('');

  return finish([
    portraitGrid(portrait, theme, initials),
    line(400, 36, 400, 356, theme.border),
    kicker('GITHUB PROFILE', left, 57),
    label(`@${config.username}`, 1208, 57, { size: 21, anchor: 'end' }),
    backdrop, noise, glyphDefinitions, `<g filter="url(#glyph-glow)">${glyphs}</g>`, sweep,
    motion(description, 620, 'fade'),
    config.location ? detail(limit(config.location, 48), left, 365, 19) : '',
    list(5, i => square(1151 + i * 17, 350, 12, theme.levels[i]))
  ].join(''));
}

export function about(config, theme) {
  const height = 114 + config.about.length * 51;
  const { label, kicker, detail, finish } = canvas(1280, height, theme, 'About · git log --graph', 12);
  const rows = config.about.map(({ message, date }, index) => {
    const y = 105 + index * 51;
    const hash = createHash('sha256').update(message).digest('hex').slice(0, 7);
    return motion([
      square(47, y - 22, 18, theme.levels[index === 0 ? 4 : 3]),
      label(hash, 89, y - 5, { size: 22, fill: theme.accent }),
      label(limit(message, index === 0 ? (date ? 43 : 56) : (date ? 57 : 72)), 218, y - 5,
        { size: 23, weight: index === 0 ? 700 : 500 }),
      index === 0 ? label('(HEAD -> main)', date ? 1006 : 1242, y - 5, { size: 19, fill: theme.accent, anchor: 'end' }) : '',
      date ? label(limit(date, 16), 1242, y - 5, { size: 19, fill: theme.muted, anchor: 'end' }) : ''
    ].join(''), index * 240 + 120, 'fade');
  }).join('');
  return finish(kicker('ABOUT', 36, 43) + detail('$ git log --graph', 966, 43, 22) +
    line(36, 62, 1244, 62, theme.border) +
    motion(rect(54, 91, 4, (config.about.length - 1) * 51 + 13, 2, theme.levels[2]), 100, 'branch') + rows);
}

export function stack(config, theme) {
  const { label, kicker, finish } = canvas(1280, 85 + Math.ceil(config.stack.length / 8) * 149, theme, 'Technology stack', 11);
  const tiles = config.stack.map(({ name, icon: slug }, index) => {
    const x = 36 + index % 8 * 152;
    const y = 64 + Math.floor(index / 8) * 149;
    return motion([
      rect(x, y, 140, 140, 13, theme.levels[0], `stroke="${theme.border}"`),
      icon(slug, x + 49, y + 25, 42, theme.accent),
      label(limit(name, 13), x + 70, y + 105, { size: 17, anchor: 'middle' }),
      square(x + 65, y + 119, 10, theme.levels[2])
    ].join(''), 110 + index * 96, 'flip');
  }).join('');
  return finish(kicker('STACK') + tiles);
}

export function stats(data, theme) {
  const { label, kicker, heading, detail, finish } = canvas(630, 382, theme, 'GitHub stats', 12);
  const metrics = [['Commits', 'commits'], ['PRs', 'prs'], ['Issues', 'issues'], ['Stars', 'stars'], ['Repos', 'repos']];
  const max = Math.max(1, ...metrics.map(([, key]) => data.stats[key] ?? 0));
  const towers = metrics.map(([name, key], index) => {
    const center = 90 + index * 112;
    const count = data.stats[key];
    const height = Math.round(7 * Math.log1p(count ?? 0) / Math.log1p(max));
    const blocks = list(7, i => rect(center - 29, 281 - i * 18, 58, 14, 3, theme.levels[0]));
    const filled = list(height, i => motion(rect(center - 29, 281 - i * 18, 58, 14, 3, theme.levels[Math.min(4, 1 + Math.floor(i / 2))]),
      100 + index * 95 + i * 122, 'drop'));
    return blocks + filled + motion(label(count == null ? '—' : format.format(count), center, 266 - Math.max(0, height - 1) * 18,
      { size: 24, weight: 700, anchor: 'middle' }), 200 + index * 95 + height * 122, 'fade') +
      label(name, center, 324, { size: 20, anchor: 'middle', fill: theme.muted });
  }).join('');
  const followers = data.stats.followers == null ? '' : ` · ${format.format(data.stats.followers)} followers`;
  return finish(kicker('STATS') + heading('GitHub activity') +
    towers + line(36, 343, 594, 343, theme.border) +
    detail(`12-month activity${followers}`, 36, 368, 17));
}

export function languages({ shares, configured, available }, theme) {
  const { label, kicker, heading, detail, finish } = canvas(630, 382, theme, 'Languages by code size', 12);
  const colors = shares.flatMap(({ percent }, index) => Array(percent).fill(theme.categories[index]));
  const tiles = list(100, index => {
    const x = 36 + index % 10 * 21;
    const y = 116 + Math.floor(index / 10) * 21;
    return square(x, y, 17, theme.levels[0]) + (colors[index]
      ? motion(square(x, y, 17, colors[index]), 90 + index * 19)
      : '');
  });
  const legend = shares.map(({ name, percent }, index) => {
    const y = 140 + index * 32;
    return motion(square(275, y - 14, 14, theme.categories[index]) +
      label(limit(name, 16), 301, y, { size: 20 }) +
      label(`${percent}%`, 594, y, { size: 20, anchor: 'end', fill: theme.muted }), 170 + index * 168, 'fade');
  }).join('');
  const empty = available ? 'No public languages' : 'Languages unavailable';
  return finish(kicker('LANGUAGES') + heading('Code by language') +
    (configured ? label('Configured mix', 594, 44, { size: 17, fill: theme.muted, anchor: 'end' }) : '') +
    tiles + legend + (shares.length ? '' : detail(empty, 275, 140)) +
    line(36, 343, 594, 343, theme.border) +
    detail(configured ? '1 square = 1% of the profile mix' :
      shares.length ? '1 square = 1% of detected code' : 'Public repositories', 36, 368, 17));
}

export function streak(data, theme) {
  const { label, kicker, heading, detail, finish } = canvas(1280, 333, theme, 'Contribution calendar and streaks', 14);
  if (!data.calendar?.weeks.length) {
    return finish(kicker('STREAK') + heading('Contribution calendar') +
      detail('Contribution calendar unavailable', 57, 153));
  }
  const { longest, current } = streaks(data.calendar);
  const weeks = data.calendar.weeks;
  const pitch = Math.min(16, 848 / Math.max(weeks.length, 1));
  const contributionDay = (day, column, highlight) => {
    const quartile = levelByName.indexOf(day.contributionLevel);
    const level = quartile !== -1 ? quartile : day.contributionCount === 0 ? 0 : Math.min(4, Math.ceil(day.contributionCount / 2));
    const tile = square(Math.round(57 + column * pitch), 134 + day.weekday * 17, 13, theme.levels[highlight ? 4 : level],
      highlight ? `stroke="${theme.accent}" stroke-width="1.4"` : '');
    if (!highlight) return level ? motion(tile, 75 + column * 15 + day.weekday * 20) : tile;
    const offset = (Date.parse(day.date) - Date.parse(longest.start)) / 86400000;
    return motion(tile, 960 + offset * Math.min(110, 1900 / longest.length));
  };
  const tiles = weeks.map((week, column) =>
    week.contributionDays.map(day => square(Math.round(57 + column * pitch), 134 + day.weekday * 17, 13, theme.levels[0]) +
      contributionDay(day, column, false) +
      (day.date >= longest.start && day.date <= longest.end ? contributionDay(day, column, true) : '')).join('')).join('');
  let lastMonth = '';
  const months = weeks.map((week, column) => {
    const month = monthDate.format(new Date(week.contributionDays[0].date));
    if (month === lastMonth) return '';
    lastMonth = month;
    if (column === 0 && week.contributionDays[0].date.slice(-2) > '15') return '';
    return detail(month, 57 + column * pitch, 119, 15);
  }).join('');
  const range = ({ start, end }) => start
    ? `${shortDate.format(new Date(start))} – ${shortDate.format(new Date(end))}` : 'No active days';
  const facts = [
    ['Contributions', format.format(data.calendar.totalContributions), 'Past 12 months'],
    ['Current streak', `${current.length} ${current.length === 1 ? 'day' : 'days'}`, range(current)],
    ['Longest streak', `${longest.length} ${longest.length === 1 ? 'day' : 'days'}`, range(longest)]
  ].map(([name, value, guide], index) => {
    const y = 85 + index * 79;
    return label(name, 953, y, { size: 17, fill: theme.accent }) +
      motion(label(value, 953, y + 28, { size: 27, weight: 700 }) + detail(guide, 953, y + 49, 16),
        390 + index * 215, 'fade');
  }).join('');
  return finish(kicker('STREAK') + heading('Contribution calendar') +
    months + tiles + line(919, 63, 919, 297, theme.border) + facts +
    list(5, index => square(110 + index * 18, 275, 13, theme.levels[index])) +
    detail('Less', 57, 287, 16) + detail('More', 206, 287, 16) +
    square(304, 275, 13, theme.levels[4], `stroke="${theme.accent}" stroke-width="1.4"`) +
    detail('Longest streak', 328, 287, 16));
}

export function section(title, theme) {
  const { heading, finish } = canvas(1280, 79, theme, title);
  return finish(motion(list(4, index => square(36 + index * 14, 33, 10, theme.levels[index + 1])), 100) +
    heading(title, 108, 50));
}

export function project(entry, theme) {
  const { label, heading, detail, finish } = canvas(630, 226, theme, entry.name, 11);
  let tagX = 34;
  const tags = (entry.tags ?? []).slice(0, 3).map((tag, index) => {
    const text = limit(tag, 16);
    const width = [...text].length * 11 + 23;
    const item = motion(rect(tagX, 174, width, 29, 6, theme.levels[0]) +
      label(text, tagX + 11, 195, { size: 17, fill: theme.muted }), 420 + index * 130);
    tagX += width + 9;
    return item;
  }).join('');
  return finish([
    icon('github', 34, 28, 23, theme.accent),
    motion(heading(limit(entry.name, 25), 34, 92), 120, 'fade'),
    entry.url && !entry.private ? path('M573 50l25-25m-15 0h15v15', 'none',
      `stroke="${theme.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`) : '',
    entry.private ? rect(512, 24, 84, 30, 6, theme.levels[0]) + detail('Private', 522, 45, 15) : '',
    motion(wrap(entry.description, 43, 2).map((row, index) => detail(row, 34, 127 + index * 25, 22)).join(''), 220, 'fade'),
    entry.language ? square(452, 32, 12, theme.levels[3]) + detail(limit(entry.language, 12), 474, 44, 17) : '',
    tags
  ].join(''));
}

export function button(entry, theme) {
  const { label, finish } = canvas(296, 92, theme, entry.name, 10);
  return finish(motion(icon(entry.icon, 23, 31, 29, theme.accent), 120, 'flip') +
    label(limit(entry.name, 13), 72, 56, { size: 23, weight: 700 }) +
    path('M251 55l19-19m-12 0h12v12', 'none', `stroke="${theme.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`));
}

export function footer(theme) {
  const { label, detail, finish } = canvas(1280, 124, theme, 'git push origin main · Everything up-to-date', 13);
  return finish([
    label('$ git push origin main', 36, 70, { size: 26, weight: 700 }),
    list(29, index => square(430 + index * 17, 54, 13, theme.levels[0]) +
      motion(square(430 + index * 17, 54, 13, theme.levels[1 + Math.floor(index / 7.25)]), 100 + index * 49)),
    motion(detail('Everything up-to-date', 943, 68, 22), 1550, 'fade')
  ].join(''));
}

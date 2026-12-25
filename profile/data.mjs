import { readFile } from 'node:fs/promises';

const DAY = 86400000;
const timestamp = date => Date.parse(date + 'T00:00:00Z');

export const isProfileRepository = (fullName, username) =>
  fullName.toLowerCase() === `${username}/${username}`.toLowerCase();

export async function loadData(username) {
  try {
    const data = JSON.parse(await readFile(new URL('data/github.json', import.meta.url), 'utf8'));
    if (!data.sample && data.username?.toLowerCase() === username.toLowerCase()) return data;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return { stats: {}, languages: null, calendar: null };
}

export function streaks(calendar) {
  const days = calendar.weeks.flatMap(week => week.contributionDays);
  const runs = [];
  let run;
  for (const day of days) {
    if (!day.contributionCount) {
      run = undefined;
      continue;
    }
    if (!run || timestamp(day.date) - timestamp(run.end) !== DAY) {
      run = { start: day.date, end: day.date, length: 0 };
      runs.push(run);
    }
    run.end = day.date;
    run.length++;
  }
  const longest = runs.reduce((best, next) => next.length >= best.length ? next : best, { length: 0 });
  const last = runs.at(-1);
  const current = last && timestamp(days.at(-1).date) - timestamp(last.end) <= DAY ? last : { length: 0 };
  return { longest, current };
}

export function languageShares(languages) {
  const ranked = languages.filter(({ bytes }) => bytes > 0).sort((a, b) => b.bytes - a.bytes);
  const total = ranked.reduce((sum, { bytes }) => sum + bytes, 0);
  if (!total) return [];
  const displayed = ranked.slice(0, 5);
  const remaining = ranked.slice(5);
  if (remaining.length) displayed.push({
    name: 'Other',
    color: null,
    bytes: remaining.reduce((sum, { bytes }) => sum + bytes, 0)
  });
  const shares = displayed.map(language => {
    const exact = language.bytes / total * 100;
    return { ...language, percent: Math.floor(exact), remainder: exact % 1 };
  });
  const spare = 100 - shares.reduce((sum, share) => sum + share.percent, 0);
  [...shares].sort((a, b) => b.remainder - a.remainder).slice(0, spare).forEach(share => share.percent++);
  return shares;
}

export function languageBreakdown(languages, fallback = []) {
  if (!Array.isArray(languages)) return { shares: [], configured: false };
  const measured = languageShares(languages);
  if (measured.length) return { shares: measured, configured: false };

  const shares = languageShares(fallback.map(({ name, percent }) => ({ name, bytes: percent })));
  return { shares, configured: shares.length > 0 };
}

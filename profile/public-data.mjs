import { isProfileRepository } from './data.mjs';

const API = 'https://api.github.com';
const WEB = 'https://github.com';

async function request(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'profile-cards', 'Accept-Language': 'en-US' },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`${url.pathname} returned HTTP ${response.status}`);
  return response;
}

async function api(path, params) {
  const url = new URL(path, API);
  url.search = new URLSearchParams(params);
  return (await request(url)).json();
}

async function available(name, run) {
  try {
    return await run();
  } catch (error) {
    console.warn(`${name} unavailable: ${error.message}`);
    return null;
  }
}

async function publicRepos(username) {
  const repos = [];
  for (let page = 1; ; page++) {
    const params = { q: `user:${username} is:public`, per_page: 100 };
    if (page > 1) params.page = page;
    const result = await api('/search/repositories', params);
    if (result.incomplete_results || result.total_count > 1000) throw new Error('GitHub repository search is incomplete');
    repos.push(...result.items);
    if (repos.length >= result.total_count) return repos;
    if (!result.items.length) throw new Error('Missing page of repository results');
  }
}

async function listPublicRepos(username) {
  const repos = [];
  for (let page = 1; ; page++) {
    const params = { type: 'owner', per_page: 100 };
    if (page > 1) params.page = page;
    const items = await api(`/users/${encodeURIComponent(username)}/repos`, params);
    repos.push(...items.filter(repo => !repo.private));
    if (items.length < 100) return repos;
  }
}

async function publicLanguages(repos, username) {
  const totals = new Map();
  for (const repo of repos) {
    // A null primary language means GitHub detected no languages in the repository.
    if (repo.private || repo.fork || !repo.language || isProfileRepository(repo.full_name, username)) continue;
    const bytes = await api(`/repos/${repo.full_name}/languages`);
    for (const [name, size] of Object.entries(bytes)) totals.set(name, (totals.get(name) ?? 0) + size);
  }
  return [...totals].map(([name, bytes]) => ({ name, bytes }))
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name, 'en'));
}

async function searchCount(path, query) {
  const result = await api(path, { q: query, per_page: 1 });
  if (result.incomplete_results || !Number.isSafeInteger(result.total_count)) throw new Error('GitHub search is incomplete');
  return result.total_count;
}

async function publicAccount(username) {
  try {
    return await api(`/users/${encodeURIComponent(username)}`);
  } catch (error) {
    const url = new URL(`/${encodeURIComponent(username)}?tab=followers`, WEB);
    const html = await (await request(url)).text();
    if (/<h3\b[^>]*>[^<]*doesn(?:’|'|&rsquo;|&#39;|&#8217;)t have any followers yet\.<\/h3>/.test(html)) {
      return { followers: 0 };
    }
    throw error;
  }
}

async function publicCalendar(username) {
  const url = new URL(`/users/${encodeURIComponent(username)}/contributions`, WEB);
  const html = await (await request(url)).text();
  // Read the visible graph's dated cells and their accessible count labels.
  const counts = new Map([...html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>\s*(No|[\d,]+) contributions? on [^<]+<\/tool-tip>/g)]
    .map(([, id, count]) => [id, count === 'No' ? 0 : Number(count.replaceAll(',', ''))]));
  const days = [];
  for (const [cell] of html.matchAll(/<td\b[^>]*\bdata-date="[^"]+"[^>]*>/g)) {
    const date = cell.match(/\bdata-date="(\d{4}-\d{2}-\d{2})"/)?.[1];
    if (!date) continue;
    const id = cell.match(/\bid="([^"]+)"/)?.[1];
    const level = cell.match(/\bdata-level="([0-4])"/)?.[1];
    const count = counts.get(id);
    if (level == null || !Number.isSafeInteger(count)) throw new Error('GitHub contribution day markup changed');
    days.push({ date, weekday: new Date(date).getUTCDay(), contributionCount: count,
      contributionLevel: ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'][level] });
  }
  days.sort((a, b) => a.date.localeCompare(b.date));
  // The default published graph can start with extra dates to align its first week.
  const year = days.slice(-365);
  const start = Date.parse(year[0]?.date);
  if (year.length !== 365 || year.some((day, index) => Date.parse(day.date) !== start + index * 86400000)) {
    throw new Error('GitHub contribution graph does not contain a continuous year');
  }
  const weeks = [];
  for (const day of year) {
    if (!weeks.length || day.weekday === 0) weeks.push({ contributionDays: [] });
    weeks.at(-1).contributionDays.push(day);
  }
  return { totalContributions: year.reduce((sum, day) => sum + day.contributionCount, 0), weeks };
}

export async function fetchPublicData(username, from, to) {
  const actor = `author:${username} is:public`;
  const range = `${from}..${to}`;
  const [account, repos, commits, prs, issues, calendar] = await Promise.all([
    available('Followers', () => publicAccount(username)),
    available('Public repositories', () => listPublicRepos(username).catch(() => publicRepos(username))),
    available('Commits', () => searchCount('/search/commits', `${actor} author-date:${range}`)),
    available('Pull requests', () => searchCount('/search/issues', `${actor} is:pr created:${range}`)),
    available('Issues', () => searchCount('/search/issues', `${actor} is:issue created:${range}`)),
    available('Contribution calendar', () => publicCalendar(username))
  ]);
  const languages = repos && await available('Languages', () => publicLanguages(repos, username));
  return {
    username,
    stats: {
      commits, prs, issues,
      stars: repos?.reduce((sum, repo) => sum + repo.stargazers_count, 0) ?? null,
      repos: repos?.length ?? account?.public_repos ?? null,
      followers: account?.followers ?? null
    },
    languages,
    calendar
  };
}

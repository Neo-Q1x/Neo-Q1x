import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { isProfileRepository } from './data.mjs';
import { fetchPublicData } from './public-data.mjs';

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const { username } = JSON.parse(await readFile(new URL('config.json', import.meta.url), 'utf8'));
const to = new Date();
const from = new Date(to);
from.setUTCDate(from.getUTCDate() - 364);
from.setUTCHours(0, 0, 0, 0);

async function graphql(query, variables) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'profile-cards'
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error(`GitHub GraphQL returned HTTP ${response.status}`);
  const { data, errors } = await response.json();
  if (errors?.length) throw new Error(errors.map(({ message }) => message).join('; '));
  return data;
}

async function fetchGraphQL() {
  const repoPage = `
    totalCount
    pageInfo { hasNextPage endCursor }
    nodes {
      id nameWithOwner stargazerCount isFork
      languages(first: 25, orderBy: { field: SIZE, direction: DESC }) {
        edges { size node { name color } }
        pageInfo { hasNextPage endCursor }
      }
    }
  `;
  const { user } = await graphql(`
    query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        followers { totalCount }
        contributionsCollection(from: $from, to: $to) {
          totalCommitContributions totalPullRequestContributions totalIssueContributions
          contributionCalendar {
            totalContributions
            weeks { contributionDays { date weekday contributionCount contributionLevel } }
          }
        }
        repositories(first: 50, privacy: PUBLIC, ownerAffiliations: OWNER) { ${repoPage} }
      }
    }
  `, { login: username, from: from.toISOString(), to: to.toISOString() });

  if (!user) throw new Error(`GitHub user ${username} was not found`);
  const { followers, contributionsCollection: contributions } = user;
  const repositories = user.repositories.totalCount;
  const languages = new Map();
  let stars = 0;
  let page = user.repositories;

  async function collectLanguages(repo) {
    let connection = repo.languages;
    for (;;) {
      for (const { size, node: { name, color } } of connection.edges) {
        const total = languages.get(name) ?? { name, color, bytes: 0 };
        total.bytes += size;
        languages.set(name, total);
      }
      if (!connection.pageInfo.hasNextPage) break;
      const { node } = await graphql(`
        query($id: ID!, $after: String!) {
          node(id: $id) {
            ... on Repository {
              languages(first: 100, after: $after, orderBy: { field: SIZE, direction: DESC }) {
                edges { size node { name color } }
                pageInfo { hasNextPage endCursor }
              }
            }
          }
        }
      `, { id: repo.id, after: connection.pageInfo.endCursor });
      connection = node.languages;
    }
  }

  for (;;) {
    for (const repo of page.nodes) {
      stars += repo.stargazerCount;
      if (!repo.isFork && !isProfileRepository(repo.nameWithOwner, username)) await collectLanguages(repo);
    }
    if (!page.pageInfo.hasNextPage) break;
    const next = await graphql(`
      query($login: String!, $after: String!) {
        user(login: $login) {
          repositories(first: 50, after: $after, privacy: PUBLIC, ownerAffiliations: OWNER) { ${repoPage} }
        }
      }
    `, { login: username, after: page.pageInfo.endCursor });
    page = next.user.repositories;
  }

  return {
    username,
    stats: {
      commits: contributions.totalCommitContributions,
      prs: contributions.totalPullRequestContributions,
      issues: contributions.totalIssueContributions,
      stars,
      repos: repositories,
      followers: followers.totalCount
    },
    languages: [...languages.values()].sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name, 'en')),
    calendar: contributions.contributionCalendar
  };
}

let data;
if (token) {
  try {
    data = await fetchGraphQL();
  } catch (error) {
    console.warn(`GraphQL unavailable: ${error.message}. Trying public GitHub endpoints.`);
  }
}
data ??= await fetchPublicData(username, from.toISOString().slice(0, 10), to.toISOString().slice(0, 10));
if (!data.calendar && !data.languages && Object.values(data.stats).every(count => count == null)) {
  throw new Error('No current GitHub data was available. The existing cache was preserved.');
}

const directory = new URL('data/', import.meta.url);
const target = new URL('github.json', directory);
const temporary = new URL(`github-${process.pid}.tmp`, directory);
await mkdir(directory, { recursive: true });
await writeFile(temporary, JSON.stringify(data, null, 2) + '\n');
await rename(temporary, target);
console.log(`Fetched public GitHub data for ${username}.`);

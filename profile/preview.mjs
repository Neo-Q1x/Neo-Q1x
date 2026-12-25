import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const readmeFile = new URL('../README.md', import.meta.url);

function previewPage(readme, theme, prefix, version = '') {
    const cards = readme.replaceAll(/"profile\/cards\/([\w-]+\.svg)"/g, `"${prefix}profile/cards/$1${version}"`);
    const controls = ['auto', 'dark', 'light'].map(name =>
      `<a href="?theme=${name}"${name === theme ? ' aria-current="page"' : ''}>${name}</a>`
    ).join('');
    return `<!doctype html>
<html lang="en" data-theme="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GitHub profile preview</title>
<style>
:root{color-scheme:light dark;--surface:#f3edf9;--ink:#281b3d;--border:#ded1f1;--selected:#e4d6f4;--focus:#7837ba}
:root[data-theme=light]{color-scheme:light}
:root[data-theme=dark]{color-scheme:dark;--surface:#0e0a16;--ink:#f3f0fa;--border:#2e2345;--selected:#2e2345;--focus:#c084fc}
@media(prefers-color-scheme:dark){:root[data-theme=auto]{--surface:#0e0a16;--ink:#f3f0fa;--border:#2e2345;--selected:#2e2345;--focus:#c084fc}}
*{box-sizing:border-box}
body{margin:0;background:var(--surface);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
main{width:min(100% - 32px, 896px);margin:22px auto 36px}
header{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:12px}
h1{font-size:16px;margin:0}
nav a{display:inline-block;text-transform:capitalize;padding:4px 11px;color:inherit;text-decoration:none;border-radius:6px}
nav a[aria-current]{background:var(--selected)}
nav a:focus-visible,section a:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
section{border:1px solid var(--border);border-radius:8px;padding:clamp(12px, 3.5vw, 32px)}
p{margin:0 0 14px}p:last-child{margin-bottom:0}
img{vertical-align:middle;max-width:100%;height:auto}
</style>
</head>
<body><main>
<header><h1>GitHub profile preview</h1><nav aria-label="Theme">${controls}</nav></header>
<section aria-label="Profile cards">${cards}</section>
</main>
<script>
  const requested = new URLSearchParams(location.search).get('theme');
  const theme = ['dark', 'light'].includes(requested) ? requested : 'auto';
  document.documentElement.dataset.theme = theme;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.textContent === theme) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (theme !== 'auto') {
    for (const image of document.querySelectorAll('picture img')) {
      image.src = image.src.replace('-dark.svg', '-' + theme + '.svg');
      image.closest('picture').replaceWith(image);
    }
  }
</script>
</body></html>`;
}

const previewDirectory = new URL('data/', import.meta.url);
await mkdir(previewDirectory, { recursive: true });
const readme = await readFile(readmeFile, 'utf8');
const paths = new Set([...readme.matchAll(/"profile\/(cards\/[\w-]+\.svg)"/g)].map(([, path]) => path));
const hash = createHash('sha256');
for (const path of paths) hash.update(await readFile(new URL(path, import.meta.url)));
const version = `?v=${hash.digest('hex').slice(0, 12)}`;
await writeFile(new URL('preview.html', previewDirectory), previewPage(readme, 'auto', '../../', version));
if (process.argv.includes('--static')) process.exit(0);

const port = Number(process.env.PORT ?? 4173);
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  try {
    if (/^\/profile\/cards\/[\w-]+\.svg$/.test(url.pathname)) {
      const svg = await readFile(new URL('..' + url.pathname, import.meta.url));
      response.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
      response.end(svg);
      return;
    }
    if (url.pathname !== '/') {
      response.writeHead(404).end();
      return;
    }
    const theme = ['dark', 'light'].includes(url.searchParams.get('theme')) ? url.searchParams.get('theme') : 'auto';
    const readme = await readFile(readmeFile, 'utf8');
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(previewPage(readme, theme, '/'));
  } catch (error) {
    const status = error.code === 'ENOENT' ? 404 : 500;
    response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(status === 404 ? 'File not found. Run npm run render first.' : 'Unable to read preview files.');
    if (status === 500) console.error(error);
  }
});

server.listen(port, '127.0.0.1', () => console.log(`Profile preview at http://127.0.0.1:${server.address().port}/`));

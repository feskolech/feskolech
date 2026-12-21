// Renders the profile header SVGs from public GitHub data. No dependencies.
import { writeFile, mkdir } from 'node:fs/promises';

const USER = 'feskolech';
const SITE = 'https://feskolech.com';
const ROLE = 'Linux System Administrator';
const OUT = new URL('../assets/', import.meta.url);

// One dark green palette for both GitHub themes.
const THEME = {
  bg: '#0a2117', bar: '#0f2e20', line: '#1f5039', text: '#d9f7e3', dim: '#7fb096', key: '#56d98a', ok: '#8dff9e', bad: '#ff8078',
  logo: ['#b4f8c4', '#56d98a', '#2b9a5c'],
  swatches: ['#14402c', '#1d5c3f', '#267a50', '#2b9a5c', '#3fba74', '#56d98a', '#8dedaa', '#d9f7e3'],
};

const LOGO = [
  '########',
  '########',
  '##......',
  '##......',
  '######..',
  '######..',
  '##......',
  '##......',
  '##......',
  '##...@@@',
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

async function api(path, { optional = false } = {}) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'profile-readme' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com/${path}`, { headers, signal: AbortSignal.timeout(15000) });
  if (optional && res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub API ${path}: HTTP ${res.status}`);
  return res.json();
}

async function siteOnline() {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(SITE, { signal: AbortSignal.timeout(10000) });
      if (res.ok) return true;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 2000));
  }
  return false;
}

function age(from, now = new Date()) {
  const start = new Date(from);
  let months = (now.getUTCFullYear() - start.getUTCFullYear()) * 12 + now.getUTCMonth() - start.getUTCMonth();
  if (now.getUTCDate() < start.getUTCDate()) months--;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const parts = [[Math.floor(months / 12), 'year'], [months % 12, 'month']].filter(([n]) => n > 0);
  return parts.map(([n, w]) => plural(n, w)).join(', ') || 'less than a month';
}

async function collect() {
  const [user, allRepos, online] = await Promise.all([
    api(`users/${USER}`), api(`users/${USER}/repos?type=owner&per_page=100`), siteOnline(),
  ]);
  // Explicit private check: these files are published.
  const repos = allRepos.filter((r) => !r.private && !r.fork && r.name !== USER);
  const releases = (await Promise.all(repos.map(async (r) => {
    const rel = await api(`repos/${USER}/${r.name}/releases/latest`, { optional: true });
    return rel && { repo: r.name, tag: rel.tag_name, at: rel.published_at };
  }))).filter(Boolean).sort((a, b) => b.at.localeCompare(a.at));

  return { created: user.created_at, repos: repos.length, online, release: releases[0] };
}

function render(d, t, mobile) {
  const L = mobile
    ? { w: 420, fs: 13, step: 25, kx: 20, vx: 136, top: 100 }
    : { w: 820, fs: 15, step: 28, kx: 256, vx: 396, top: 104 };
  const date = d.release && new Date(d.release.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const rows = [
    ['Role', ROLE],
    ['Uptime', `${age(d.created)}${mobile ? '' : ' on GitHub'}`],
    ['Host', new URL(SITE).host, d.online],
    ['Repos', `${d.repos} public`],
    ['Motto', mobile ? 'automate it before 3 am' : 'automate it before it wakes you at 3 am'],
    d.release && ['Latest release', `${d.release.repo} ${d.release.tag}${mobile ? '' : `, ${date}`}`],
  ].filter(Boolean);

  const rowsTop = L.top + 38;
  const swY = rowsTop + rows.length * L.step - 4;
  const promptY = swY + 54;
  const h = promptY + 24;
  const cw = L.fs * 0.6;
  const cmd = 'neofetch';
  const px = mobile ? 20 : 28;
  let n = 0;
  const show = () => `class="in" style="animation-delay:${(1.0 + n++ * 0.11).toFixed(2)}s"`;

  const cell = 20;
  const logoY = L.top - 14;
  const logo = mobile ? '' : `<g ${show()}>${LOGO.flatMap((row, y) => [...row].map((c, x) => {
    if (c === '.') return '';
    const fill = c === '@' ? t.text : t.logo[Math.min(2, Math.floor((x + y) / 4))];
    return `<rect x="${44 + x * cell}" y="${logoY + y * cell}" width="${cell - 2}" height="${cell - 2}" fill="${fill}"${c === '@' ? ' class="blink"' : ''}/>`;
  })).join('')}</g>`;

  const body = rows.map(([k, v, state], i) => {
    const y = rowsTop + i * L.step;
    const status = state === undefined ? '' : `<tspan dx="${cw}" fill="${state ? t.ok : t.bad}">● ${state ? 'online' : 'offline'}</tspan>`;
    return `<g ${show()}><text x="${L.kx}" y="${y}" fill="${t.key}" font-weight="600">${k}</text><text x="${L.vx}" y="${y}" fill="${t.text}">${esc(v)}${status}</text></g>`;
  }).join('\n');

  const prompt = (y, x = px) => `<text x="${x}" y="${y}" fill="${t.ok}" textLength="${cw}">$</text>`;
  const cmdX = px + cw * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${L.w}" height="${h}" viewBox="0 0 ${L.w} ${h}" role="img" aria-label="${USER}: terminal profile card">
<style>
text{font-family:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,"Liberation Mono",monospace;font-size:${L.fs}px;white-space:pre}
.in{animation:in .25s ease-out backwards}
.type{animation:type .7s steps(${cmd.length}) .2s backwards}
.blink{animation:blink 1.1s steps(1) infinite}
@keyframes in{from{opacity:0}}
@keyframes type{from{width:0}}
@keyframes blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){.in,.type,.blink{animation:none}}
</style>
<clipPath id="c"><rect class="type" x="${cmdX}" y="46" width="${cw * cmd.length + 1}" height="30"/></clipPath>
<rect x=".5" y=".5" width="${L.w - 1}" height="${h - 1}" rx="8" fill="${t.bg}" stroke="${t.line}"/>
<path d="M1 34V8.5A7.5 7.5 0 0 1 8.5 1H${L.w - 8.5}A7.5 7.5 0 0 1 ${L.w - 1} 8.5V34Z" fill="${t.bar}"/>
<path d="M1 34.5H${L.w - 1}" stroke="${t.line}"/>
<text x="${L.w / 2}" y="22" text-anchor="middle" fill="${t.dim}" style="font-size:12px">${USER}@github: ~</text>
${prompt(66)}
<text x="${cmdX}" y="66" fill="${t.text}" textLength="${cw * cmd.length}" clip-path="url(#c)">${cmd}</text>
${logo}
<g ${show()}><text x="${L.kx}" y="${L.top}" font-weight="600" fill="${t.key}">${USER}<tspan fill="${t.dim}">@</tspan>github</text>
<path d="M${L.kx} ${L.top + 11.5}H${L.w - px}" stroke="${t.line}"/></g>
${body}
<g ${show()}>${t.swatches.map((c, i) => `<rect x="${L.kx + i * 26}" y="${swY}" width="26" height="14" fill="${c}"/>`).join('')}</g>
<g ${show()}>${prompt(promptY)}<rect class="blink" x="${cmdX}" y="${promptY - L.fs + 2}" width="${cw}" height="${L.fs + 2}" fill="${t.text}"/></g>
</svg>
`;
}

const data = await collect();
await mkdir(OUT, { recursive: true });
await writeFile(new URL('card.svg', OUT), render(data, THEME, false));
await writeFile(new URL('card-mobile.svg', OUT), render(data, THEME, true));
console.log(data);

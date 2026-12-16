import { mkdir, writeFile } from 'node:fs/promises'

const themes = {
  dark: {
    bg: '#0d1412', panel: '#121e18', line: '#263c30', text: '#edf8f0', muted: '#a4bbaf',
    green: '#74ec9c', quiet: '#172a21', tile: ['#1a2d23', '#225b39', '#2c854c', '#40b965', '#74ec9c'],
    code: ['#74ec9c', '#66cacc', '#c5a6f3', '#edd182', '#849d92'],
  },
  light: {
    bg: '#f7fbf8', panel: '#eaf4ed', line: '#c1d8c9', text: '#15281d', muted: '#405e4d',
    green: '#115d32', quiet: '#deece2', tile: ['#deece2', '#acd9b9', '#72ba87', '#398854', '#16643a'],
    code: ['#187842', '#2b7880', '#7251ad', '#8a6518', '#657d70'],
  },
}
const fullWidth = 784
const dayMs = 86_400_000
const iso = (ms) => new Date(ms).toISOString().slice(0, 10)
const digits = new Intl.NumberFormat('en-US')
const month = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c])
const box = (x, y, w, h, color, radius = 0, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${color}" ${extra}/>`
const text = (x, y, content, size, color, options = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" ${options}>${esc(content)}</text>`
const mono = (x, y, content, size, color, options = '') =>
  text(x, y, content, size, color, `class="mono" ${options}`)
const heavy = 'font-weight="700"'
const end = 'text-anchor="end"'
const move = (content, index, kind = 'rise') =>
  `<g class="${kind}" style="--delay:${(index * 0.12).toFixed(2)}s">${content}</g>`
const glyphs = {
  O: ['01110', '11011', '10001', '10001', '10001', '11011', '01110'],
  M: ['10001', '11011', '11111', '10101', '10001', '10001', '10001'],
  K: ['10010', '10110', '11100', '11000', '11100', '10110', '10010'],
  A: ['01110', '11011', '10001', '11111', '10001', '10001', '10001'],
  R: ['11110', '11011', '10001', '11110', '10100', '10010', '10001'],
}

function svg(w, h, title, theme, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="title">
<title id="title">${esc(title)}</title>
<style>
  text{font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
  .mono{font-family:ui-monospace,"Cascadia Mono","SFMono-Regular",Consolas,"Liberation Mono",monospace}
  .rise,.wave,.wipe,.flip{transform-box:fill-box;transform-origin:center;animation-delay:var(--delay,0s)}
  .rise{animation-name:rise;animation-duration:8s;animation-iteration-count:infinite}
  .wave{animation-name:wave;animation-duration:8s;animation-iteration-count:infinite}
  .flip{animation-name:flip;animation-duration:8s;animation-iteration-count:infinite}
  .wipe{animation-name:wipe;animation-duration:8s;animation-iteration-count:infinite}
  @keyframes rise{0%,100%{opacity:0;transform:translateY(6px)} 12%,91%{opacity:1;transform:none}}
  @keyframes wave{0%,100%{opacity:0} 14%,91%{opacity:1}}
  @keyframes flip{0%,100%{opacity:0;transform:scaleY(.2)} 13%,91%{opacity:1;transform:none}}
  @keyframes wipe{0%,100%{stroke-dashoffset:136} 16%,90%{stroke-dashoffset:0}}
  @media(prefers-reduced-motion:reduce){.rise,.wave,.wipe,.flip{animation:none} .wipe{stroke-dashoffset:0}}
</style>
${box(0.5, 0.5, w - 1, h - 1, theme.bg, 16, `stroke="${theme.line}"`)}
${body}
</svg>\n`
}

function hero(profile, pixels, t) {
  const x = 270
  const portrait = pixels.map((color, i) =>
    box(33 + (i % 40) * 4.95, 35 + Math.floor(i / 40) * 4.95, 4.36, 4.36, `#${color}`, 0.45)
  ).join('')
  const name = profile.name.toUpperCase()
  const glyph = Array.from(name, (ch) => {
    if (!glyphs[ch]) throw new Error(`Add a pixel glyph for “${ch}”`)
    return glyphs[ch]
  })
  const nameCells = Array.from({ length: 7 }, (_, row) => {
    const bits = glyph.map((character) => character[row]).join('0')
    return [...bits].map((bit, col) => {
      const noise = (row * 19 + col * 31 + row * col * 3) % 29
      const px = x + col * 14.9
      const py = 79 + row * 14.9
      const base = box(px, py, 12.5, 12.5, t.tile[noise < 3 ? 2 : noise < 8 ? 1 : 0], 1.9)
      return base + (bit === '1' ? move(box(px, py, 12.5, 12.5, t.green, 1.9), (row + col) / 4, 'wave') : '')
    }).join('')
  }).join('')
  return [
    box(26, 28, 212, 212, t.panel, 10, `stroke="${t.line}"`),
    portrait,
    mono(33, 265, '@' + profile.user, 16, t.muted),
    mono(x, 52, '$ whoami', 19, t.green, heavy),
    nameCells,
    text(x, 225, profile.role, 27, t.text, heavy),
    text(x, 258, profile.location, 19, t.muted),
  ].join('')
}

function about(profile, t) {
  const branch = `<path class="wipe" d="M 42,78 V 214" stroke="${t.tile[2]}" stroke-width="2" stroke-dasharray="136" fill="none"/>`
  const entries = profile.about.map(([label, line], i) => {
    const y = 97 + i * 57
    return move(
      box(36, y - 13, 12, 12, i === 0 ? t.green : t.tile[3], 2) +
      mono(64, y, label, 16, t.green, heavy) +
      text(145, y + 1, line, 20, t.text),
      i + 1,
    )
  }).join('')
  return mono(28, 45, '$ git log --about', 21, t.green, heavy) + branch + entries
}

function toolStack(profile, t) {
  return text(28, 44, 'Stack', 28, t.text, heavy) +
    profile.tools.map(([icon, name], i) => {
      const x = 28 + (i % 4) * 184
      const y = 65 + Math.floor(i / 4) * 62
      return move(
        box(x, y, 176, 51, t.panel, 8, `stroke="${t.line}"`) +
        box(x + 9, y + 9, 32, 32, t.quiet, 5) +
        mono(x + 25, y + 30, icon, 13, t.green, `${heavy} text-anchor="middle"`) +
        text(x + 49, y + 31, name, 16, t.text, heavy),
        i / 2,
        'flip',
      )
    }).join('')
}

function wrapWords(content, length) {
  const lines = ['']
  for (const word of content.split(' ')) {
    const last = lines.length - 1
    if (lines[last] && lines[last].length + word.length + 1 > length) lines.push(word)
    else lines[last] += (lines[last] ? ' ' : '') + word
  }
  return lines
}

function projectCard(project, i, t) {
  const graph = Array.from({ length: 24 }, (_, j) => {
    const seed = (j * 71 + i * 29 + Math.floor(j / 4) * 8) % 17
    const level = seed < 7 ? 0 : (seed % 4) + 1
    const px = 303 + (j % 6) * 8.1
    const py = 27 + Math.floor(j / 6) * 8.1
    return box(px, py, 6.1, 6.1, t.tile[0], 1) +
      (level ? move(box(px, py, 6.1, 6.1, t.tile[level], 1), j / 4, 'wave') : '')
  }).join('')
  const lines = wrapWords(project.description, 38)
  return [
    mono(21, 39, project.label, 14, t.green, heavy),
    graph,
    text(21, 77, project.name, 27, t.text, heavy),
    ...lines.map((line, index) => text(21, 109 + index * 21, line, 17, t.muted)),
    mono(21, 186, project.tags, 13, t.green),
    text(351, 187, '↗', 23, t.green, end),
  ].join('')
}

function calendarDays(activity) {
  const days = []
  let streak = 0
  let longest = 0
  let bestEnd = -1
  for (let day = Date.parse(activity.from); day <= Date.parse(activity.to); day += dayMs) {
    const count = activity.counts[iso(day)] || 0
    streak = count ? streak + 1 : 0
    if (streak > longest) {
      longest = streak
      bestEnd = days.length
    }
    days.push({ day, count })
  }
  return { days, longest, bestEnd }
}

function activityCard(activity, t) {
  const { days, longest, bestEnd } = calendarDays(activity)
  const total = days.reduce((n, day) => n + day.count, 0)
  const active = days.filter((day) => day.count > 0).length
  const offset = new Date(days[0].day).getUTCDay()
  const cols = Math.ceil((days.length + offset) / 7)
  const step = 692 / Math.max(53, cols)
  const level = (count) => count > 8 ? 4 : count > 4 ? 3 : count > 1 ? 2 : count ? 1 : 0
  const cells = days.map(({ count }, i) => {
    const week = Math.floor((i + offset) / 7)
    const x = 52 + week * step
    const y = 183 + ((i + offset) % 7) * 13
    const isBest = i > bestEnd - longest && i <= bestEnd
    const tile = box(x, y, 10.4, 10.4, t.tile[level(count)], 2,
      isBest ? `stroke="${t.green}" stroke-width="1.2"` : '')
    return count ? box(x, y, 10.4, 10.4, t.tile[0], 2) + move(tile, week / 5, 'wave') : tile
  }).join('')
  const monthLabels = days.flatMap(({ day }, i) => {
    const date = new Date(day)
    if (date.getUTCDate() > 7 || (i + offset) % 7 !== 0) return []
    const week = (i + offset) / 7
    const x = 52 + week * step
    return x + 24 > 756 ? [] : [mono(x, 171, month.format(date), 13, t.muted)]
  })
  const stats = [[total, 'Contributions'], [active, 'Active days'], [longest, 'Best streak · days'], [activity.publicRepos, 'Public repos']]
  const tiles = stats.map(([n, label], i) => {
    const x = 28 + i * 183
    return box(x, 65, 178, 71, t.panel, 8, `stroke="${t.line}"`) +
      move(mono(x + 13, 98, digits.format(n), 28, t.green, heavy), i + 1) +
      text(x + 13, 121, label, 15, t.muted)
  }).join('')
  return text(28, 45, 'GitHub activity', 28, t.text, heavy) +
    mono(756, 43, 'PAST YEAR', 14, t.muted, end) + tiles + monthLabels.join('') +
    [1, 3, 5].map((day, i) => mono(27, 192 + day * 13, ['M', 'W', 'F'][i], 13, t.muted)).join('') +
    cells + text(28, 301, 'Outlined squares mark the longest streak.', 15, t.muted) +
    ['Less', ...t.tile, 'More'].map((entry, i) =>
      i > 0 && i < 6 ? box(650 + i * 12, 290, 9, 9, entry, 1.4)
        : mono(i === 0 ? 624 : 727, 299, entry, 11, t.muted)
    ).join('')
}

function languageMix(languages) {
  const ranked = Object.entries(languages).filter(([, bytes]) => bytes > 0).sort((a, b) => b[1] - a[1])
  const total = ranked.reduce((sum, [, bytes]) => sum + bytes, 0)
  if (!total) return []
  const major = ranked.filter(([, bytes], i) => i < 4 && bytes / total >= 0.02)
  const rest = total - major.reduce((sum, [, bytes]) => sum + bytes, 0)
  const entries = rest > 0 ? [...major, ['Other', rest]] : major
  const values = entries.map(([name, value], i) => ({
    name, i, percent: Math.floor(value * 100 / total), fraction: value * 100 % total,
  }))
  const remainder = 100 - values.reduce((n, value) => n + value.percent, 0)
  const priority = [...values].sort((a, b) => b.fraction - a.fraction).slice(0, remainder)
  for (const value of priority) value.percent++
  return values.filter((value) => value.percent)
}

function languagesCard(activity, t) {
  const parts = languageMix(activity.languages)
  const heading = text(28, 44, 'Code languages', 28, t.text, heavy) +
    text(28, 73, 'Measured in bytes across Helios and Helios Interviewer.', 18, t.muted)
  if (!parts.length) return heading + text(28, 133, 'GitHub has no language data for these projects yet.', 19, t.muted)
  const cells = parts.flatMap(({ percent, i }) => Array(percent).fill(t.code[i]))
  const squares = cells.map((color, i) => {
    const x = 28 + (i % 25) * 12.05
    const y = 94 + Math.floor(i / 25) * 16
    return box(x, y, 9.6, 11, t.quiet, 1.5) + move(box(x, y, 9.6, 11, color, 1.5), i / 8, 'wave')
  }).join('')
  const rows = parts.map(({ name, i, percent }, idx) =>
    box(366, 93 + idx * 18, 10, 10, t.code[i], 2) +
    text(386, 103 + idx * 18, name, 15, t.text) +
    mono(561, 103 + idx * 18, `${percent}%`, 15, t.muted, end)
  ).join('')
  return heading + squares + rows
}

function footer(t) {
  return mono(28, 38, '$ git push origin main', 18, t.green, heavy) +
    Array.from({ length: 13 }, (_, i) =>
      box(288 + i * 11, 25, 8, 12, t.quiet, 2) +
      move(box(288 + i * 11, 25, 8, 12, t.tile[3], 2), i / 2, 'wave')
    ).join('') +
    mono(757, 38, 'Everything up-to-date', 16, t.muted, end)
}

function picture(key, alt, width) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="./assets/${key}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="./assets/${key}-light.svg"><img alt="${esc(alt)}" src="./assets/${key}-dark.svg" width="${width}"></picture>`
}

function markdown(profile, cards, activity) {
  const image = (key) => {
    const card = cards.find((item) => item.key === key)
    return picture(key, card.alt, card.width)
  }
  const sum = Object.values(activity.counts).reduce((n, count) => n + count, 0)
  const languages = languageMix(activity.languages).map(({ name, percent }) => `${name} ${percent}%`).join(', ')
  return [
    `<p align="center">${image('header')}</p>`,
    `<p align="center">${profile.links.map(([label, url]) => `<a href="${url}">${label}</a>`).join(' · ')}</p>`,
    `<p align="center">${image('about')}</p>`,
    '## Selected work',
    `<p align="center">\n${profile.projects.map((p, i) => `  <a href="${p.url}">${image('project-' + (i + 1))}</a>`).join('\n')}\n</p>`,
    `<p align="center">${image('stack')}</p>`,
    `<p align="center">${image('activity')}</p>`,
    `<p align="center">${image('languages')}</p>`,
    `<p align="center">${image('footer')}</p>`,
    '<details>\n<summary>Profile in text</summary>',
    `**${profile.fullName}** · ${profile.role} · ${profile.location}`,
    profile.about.map(([, line]) => `- ${line}`).join('\n'),
    profile.projects.map((p) => `- [${p.name}](${p.url}) · ${p.description}`).join('\n'),
    `**Stack** · ${profile.tools.map(([, name]) => name).join(', ')}`,
    `**Activity** · ${sum} contributions in the past year, ${calendarDays(activity).longest}-day best streak, ${activity.publicRepos} public repos.`,
    `**Code languages** · ${languages || 'No language data yet'}.`,
    '</details>',
  ].join('\n\n') + '\n'
}

function previewHtml(profile, cards, results) {
  const node = (card) => {
    const src = (theme) => 'data:image/svg+xml;base64,' + Buffer.from(results.get(`${card.key}-${theme}`)).toString('base64')
    return `<img class="card" alt="${esc(card.alt)}" src="${src('dark')}" data-dark="${src('dark')}" data-light="${src('light')}" width="${card.width}" height="${card.height}">`
  }
  const projectTiles = cards.filter((card) => card.key.startsWith('project-'))
  const show = (key) => node(cards.find((card) => card.key === key))
  return `<!doctype html><html lang="en" data-theme="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(profile.fullName)} · GitHub profile preview</title>
<style>
  :root{color-scheme:dark;--bg:#090e0c;--fg:#edf8f0;--accent:#85eea6;--line:#34493d;--surface:#17231c}
  :root[data-theme="light"]{color-scheme:light;--bg:#f0f5f1;--fg:#15281d;--accent:#115d32;--line:#8eaf99;--surface:#e3eee6}
  *{box-sizing:border-box} body{margin:0;background:var(--bg);color:var(--fg);font:16px system-ui,sans-serif}
  main{max-width:828px;margin:0 auto;padding:22px} img{max-width:100%;height:auto;display:block;width:100%}
  header,nav{display:flex;align-items:center;gap:16px;flex-wrap:wrap} header{justify-content:space-between;margin-bottom:18px}
  nav{justify-content:center;margin:14px 0 22px} a{color:var(--accent)} a:focus-visible,button:focus-visible{outline:2px solid var(--accent);outline-offset:4px}
  button{border:1px solid var(--line);border-radius:7px;background:var(--surface);color:var(--fg);padding:8px 12px;font:inherit;cursor:pointer}
  h1{font-size:17px;margin:0;font-weight:600} h2{font-size:22px;margin:1em 0 .7em} section{display:grid;gap:12px;margin-top:14px}
  .projects{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  .projects a:hover{filter:brightness(1.1)} @media(max-width:590px){main{padding:14px}.projects{grid-template-columns:1fr}}
</style><main>
<header><h1>GitHub profile preview</h1><button type="button" id="theme">Show light theme</button></header>
${show('header')}
<nav aria-label="Profile links">${profile.links.map(([label, url]) => `<a href="${url}">${label}</a>`).join('')}</nav>
${show('about')}
<h2>Selected work</h2><div class="projects">${projectTiles.map((card, i) => `<a href="${profile.projects[i].url}">${node(card)}</a>`).join('')}</div>
<section aria-label="Stack and GitHub activity">${['stack', 'activity', 'languages', 'footer'].map(show).join('')}</section>
</main><script>
  const button = document.getElementById('theme')
  button.addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = theme
    button.textContent = theme === 'dark' ? 'Show light theme' : 'Show dark theme'
    for (const img of document.querySelectorAll('.card')) img.src = img.dataset[theme]
  })
</script></html>`
}

export async function renderProfile(profile, activity, portrait, preview) {
  const cards = [
    { key: 'header', height: 287, alt: `${profile.fullName}, ${profile.role}, ${profile.location}. Pixel portrait.`, body: (t) => hero(profile, portrait, t) },
    { key: 'about', height: 241, alt: 'About Omkar, formatted as a Git log.', body: (t) => about(profile, t) },
    ...profile.projects.map((p, i) => ({
      key: 'project-' + (i + 1), width: 376, height: 206, alt: p.name + ' · ' + p.label + ' · ' + p.description,
      body: (t) => projectCard(p, i, t),
    })),
    { key: 'stack', height: 198, alt: 'Tools used across the featured projects.', body: (t) => toolStack(profile, t) },
    { key: 'activity', height: 320, alt: 'GitHub contributions, active days, longest streak and public repositories.', body: (t) => activityCard(activity, t) },
    { key: 'languages', height: 196, alt: 'Code language distribution for Helios and Helios Interviewer.', body: (t) => languagesCard(activity, t) },
    { key: 'footer', height: 62, alt: 'git push origin main. Everything up-to-date.', body: footer },
  ].map((card) => ({ width: fullWidth, ...card }))
  const assets = new URL('../assets/', import.meta.url)
  await mkdir(assets, { recursive: true })
  const results = new Map()
  for (const [themeName, theme] of Object.entries(themes)) {
    for (const { key, width, height, alt, body } of cards) {
      results.set(`${key}-${themeName}`, svg(width, height, alt, theme, body(theme)))
    }
  }
  await Promise.all([
    ...Array.from(results, ([filename, source]) => writeFile(new URL(filename + '.svg', assets), source)),
    writeFile(new URL('../README.md', import.meta.url), markdown(profile, cards, activity)),
    ...(preview ? [writeFile(preview, previewHtml(profile, cards, results))] : []),
  ])
}

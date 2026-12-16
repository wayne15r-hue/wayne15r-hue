import { readFile, writeFile } from 'node:fs/promises'
import { renderProfile } from './render.mjs'

const readJSON = async (file) => JSON.parse(await readFile(new URL(file, import.meta.url), 'utf8'))
const profile = await readJSON('./profile.json')
const snapshotFile = new URL('./activity.json', import.meta.url)
const dayMs = 86_400_000

async function request(url, accept) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'github-profile-readme-refresh', Accept: accept },
    signal: AbortSignal.timeout(25_000),
  })
  if (!response.ok) throw new Error(`GitHub returned ${response.status} for ${url}`)
  return response
}

export function parseCalendar(html) {
  const tooltips = new Map()
  const calendar = new Map()
  for (const match of html.matchAll(/<tool-tip\b([^>]*)>([^<]*)<\/tool-tip>/gi)) {
    const id = match[1].match(/\bfor="([^"]+)"/)?.[1]
    const count = match[2].trim().match(/^(No|[\d,]+) contributions?\b/i)?.[1]
    if (id && count) tooltips.set(id, count === 'No' ? 0 : Number(count.replaceAll(',', '')))
  }
  for (const match of html.matchAll(/<td\b([^>]*\bdata-date="\d{4}-\d{2}-\d{2}"[^>]*)>/gi)) {
    const date = match[1].match(/\bdata-date="([^"]+)"/)[1]
    const id = match[1].match(/\sid="([^"]+)"/)?.[1]
    const count = tooltips.get(id)
    if (!Number.isSafeInteger(count) || calendar.has(date)) {
      throw new Error(`GitHub contribution calendar returned an unexpected cell for ${date}`)
    }
    calendar.set(date, count)
  }
  const dates = [...calendar.keys()].sort()
  const reported = html.match(/([\d,]+) contributions?\s+in the last year/i)?.[1]
  const sum = [...calendar.values()].reduce((acc, count) => acc + count, 0)
  if (dates.length < 365 || dates.length > 373 ||
      dates.some((date, index) => Date.parse(date) !== Date.parse(dates[0]) + index * dayMs) ||
      (reported && Number(reported.replaceAll(',', '')) !== sum)) {
    throw new Error('GitHub contribution calendar failed its date or count checks')
  }
  return {
    from: dates[0],
    to: dates.at(-1),
    counts: Object.fromEntries(dates.filter((date) => calendar.get(date)).map((date) => [date, calendar.get(date)])),
  }
}

async function fetchActivity() {
  const user = encodeURIComponent(profile.user)
  const api = (path) => request(`https://api.github.com/${path}`, 'application/vnd.github+json').then((response) => response.json())
  const [calendar, account, ...languageSets] = await Promise.all([
    request(`https://github.com/users/${user}/contributions`, 'text/html')
      .then((response) => response.text()).then(parseCalendar),
    api(`users/${user}`),
    ...profile.languageRepos.map((repo) => api(`repos/${user}/${encodeURIComponent(repo)}/languages`)),
  ])
  if (!Number.isSafeInteger(account.public_repos)) throw new Error('GitHub did not return a public repository count')
  const totals = new Map()
  for (const languages of languageSets) {
    for (const [name, bytes] of Object.entries(languages)) {
      if (!Number.isSafeInteger(bytes) || bytes < 0) throw new Error(`Invalid language total for ${name}`)
      totals.set(name, (totals.get(name) || 0) + bytes)
    }
  }
  return {
    from: calendar.from,
    to: calendar.to,
    publicRepos: account.public_repos,
    counts: calendar.counts,
    languages: Object.fromEntries([...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))),
  }
}

export async function main(args) {
  const refresh = args.includes('--refresh')
  const previewIndex = args.indexOf('--preview')
  const preview = previewIndex < 0 ? undefined : args[previewIndex + 1]
  if (previewIndex >= 0 && !preview) throw new Error('--preview requires an output path')
  const activity = refresh ? await fetchActivity() : await readJSON('./activity.json')
  const portrait = (await readFile(new URL('./portrait.hex', import.meta.url), 'utf8')).match(/[\da-f]{6}/gi) || []
  if (portrait.length !== 1600) throw new Error('The pixel portrait must be a 40×40 grid')
  await renderProfile(profile, activity, portrait, preview)
  if (refresh) await writeFile(snapshotFile, JSON.stringify(activity, null, 2) + '\n')
}

if (import.meta.main) await main(process.argv.slice(2))

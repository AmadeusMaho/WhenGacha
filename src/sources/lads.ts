import { viaProxy } from '../net'
import type { Featured, GameEvent, Kind, PromoCode, RewardItem } from '../types'
import type { GameSync } from './ennead'
import { pullsIn } from './pulls'

/**
 * Love and Deepspace (Infold / Papergames; tres servidores: Asia, Europa y América, cada uno con su "Server Time"). Fuente revisada el
 * 30 nov 2026: **loveanddeepspace.wiki.gg**, la wiki inglesa (muy activa; sus plantillas se rellenan solas desde sus tablas Cargo).
 * Su robots.txt permite las páginas (`/wiki/…`) y cierra `api.php`, `index.php` y `rest.php` a los robots genéricos: solo se leen páginas.
 *  - **Portada** (`/wiki/Love_and_Deepspace_Wiki`, 1 petición, caché de 3 h): un bloque por banner (Wish Pool) y por evento vigente, con su
 *    tipo (`lads-label Limited-Wish-Pool-Rerun`), su banner, los recuerdos destacados (con icono) y, por región, el fin en UTC
 *    (`<div class="jst-countdown" data-jst-time="2026-12-04 21:00">`; el script de la wiki lo lee con `Date.UTC`).
 *  - **Página de cada uno** (la del enlace del bloque; ≤10 por ciclo, 12 h): el periodo en hora del servidor ("2026-11-25 05:00 (Server Time)
 *    — 2026-12-05 04:59 (Server Time)"; en la página de un banner original salen también sus reposiciones, se toma la del mismo nombre) y,
 *    en los eventos de inicio de sesión, la recompensa de cada día (icono + cantidad + nombre).
 *    La zona de cada región sale de comparar ese fin con el de la portada: Asia UTC+8, Europa UTC+2 y América UTC-7 el 30 nov 2026.
 *  - **Códigos**: página "Redemption Codes" (código, plazo en UTC+8 y recompensas).
 *  - **Hunter Contest** (página "Hunter_Contest", 12 h): tabla "Senior Hunter Contest Season History" con el día de inicio y fin de cada
 *    temporada de dos semanas, también las siguientes (la wiki las tiene hasta ene 2027). Es lo único próximo que publica la wiki: la temporada
 *    vigente y las dos siguientes van como desafíos. Cambian a las 05:00 hora del servidor, como todo el juego; la zona de cada región sale de
 *    los bloques de la portada.
 *  - **Descripción**: la frase destacada de la página del evento (`lads-callout-content`) o, si no tiene, el correo oficial ("Related Mail").
 * Sin banners ni eventos próximos: la wiki solo lista lo vigente y lo pasado.
 */
const HOST = 'https://loveanddeepspace.wiki.gg'
const HOUR = 3_600_000
const DAY = 24 * HOUR
const MAX_PAGES = 10
const REGIONS: Record<string, string> = { Asia: 'asia', Europe: 'eu', America: 'na' }
const BASE = 'na'
/** Zona de cada región si ningún bloque de la portada la da (medida el 30 nov 2026). */
const OFFSETS: Record<string, number> = { asia: 8, eu: 2, na: -7 }
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&#8212;/g, '—').replace(/&#x20;|&#160;|&nbsp;/g, ' ').replace(/&#x2022;|&#8226;/g, '•')
const abs = (src: string) => `${HOST}${src.replace(/\?[0-9a-f]+$/, '')}`
const iso = (ms: number) => new Date(ms).toISOString()
const utc = (s: string) => { const m = /(\d{4})-(\d{2})-(\d{2}) (\d{1,2}):(\d{2})/.exec(s); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : NaN }

async function page(path: string): Promise<string> {
  const res = await fetch(viaProxy(`${HOST}${path}`))
  if (!res.ok) throw new Error(`loveanddeepspace.wiki.gg ${path} → HTTP ${res.status}`)
  return res.text()
}

export interface LadsBlock { title: string; label: string; path?: string; image?: string; featured: Featured[]; ends: Record<string, number> }

/** Bloques de la portada: cada uno empieza por su título (`<p style="width:100%;font-family: var(--wiki-content-heading-font-family)…">`). */
export function ladsBlocks(html: string): LadsBlock[] {
  const out: LadsBlock[] = []
  for (const p of html.split('<p style="width:100%;font-family: var(--wiki-content-heading-font-family)').slice(1)) {
    const title = decode(p.slice(p.indexOf('>') + 1, p.indexOf('</p>')).replace(/<[^>]+>/g, '')).trim()
    const ends: Record<string, number> = {}
    for (const m of p.matchAll(/>(Asia|Europe|America) &#8212; [^<]*<\/p>[\s\S]*?data-jst-time="([^"]+)"/g)) ends[REGIONS[m[1]]] = utc(m[2])
    if (!title || !Object.keys(ends).length) continue
    const head = /class="lads-dynamic-image"><a href="([^"]+)"[^>]*><img alt="[^"]*" src="([^"]+)"/.exec(p)
    const featured: Featured[] = []
    for (const m of p.matchAll(/class="icon image"><img alt="[^"]*" src="([^"]+)"[\s\S]*?Memory_Rarity_(\d)[\s\S]*?class="link-container"><a href="[^"]+" title="([^"]+)"/g)) {
      const name = decode(m[3])
      if (!featured.some(f => f.name === name)) featured.push({ name, icon: abs(m[1]), rarity: +m[2] })
    }
    out.push({ title, label: /class="lads-label ([^"\s]+)/.exec(p)?.[1] ?? '', path: head?.[1], image: head ? abs(head[2]) : undefined, featured, ends })
  }
  return out
}

/** Periodo en hora del servidor de la página: el que sigue al título del bloque (reposiciones en la página del original) o el primero. */
export function ladsPeriod(html: string, title: string): [number, number] | null {
  const text = decode(html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ')
  const re = /(\d{4}-\d{2}-\d{2} \d{1,2}:\d{2}) \(Server Time\) — (\d{4}-\d{2}-\d{2} \d{1,2}:\d{2}) \(Server Time\)/
  const at = text.indexOf(`${title} `)
  const m = (at >= 0 ? re.exec(text.slice(at, at + 600)) : null) ?? re.exec(text)
  return m ? [utc(m[1]), utc(m[2])] : null
}

/** Recompensas por día de los eventos de inicio de sesión: "[Diamond icon.png] 300 [Item SSR frame front.png] Diamond" (sumadas por nombre). */
export function ladsDayRewards(html: string): RewardItem[] {
  const out = new Map<string, RewardItem>()
  for (const m of html.matchAll(/<img alt="([^"]+?) icon\.png" src="([^"]+)"[^>]*>[\s\S]{0,400}?>\s*([\d,]+)\s*<[\s\S]{0,400}?frame front\.png"[^>]*>[\s\S]{0,200}?>\s*([^<>]{2,60}?)\s*</g)) {
    const name = decode(m[4]).trim(), amount = +m[3].replace(/,/g, '')
    if (!amount || /^\d|\[DAY\]|DAY/.test(name)) continue
    const cur = out.get(name)
    out.set(name, { name, amount: (cur?.amount ?? 0) + amount, icon: cur?.icon ?? abs(m[2]) })
  }
  return [...out.values()]
}

/** "DEEPSPACE6 ( 2026-06-28 19:30 (UTC+8) — 2026-07-23 23:59 (UTC+8) ) 10 Empyrean Wish AWOOOOOO ( … )" → códigos vigentes. */
export function ladsCodes(html: string, now = Date.now()): PromoCode[] {
  const i = html.indexOf('mw-parser-output')
  const text = decode(html.slice(i).replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ')).replace(/&#91;\s*\d+\s*&#93;/g, ' ').replace(/\s+/g, ' ')
  const out: PromoCode[] = []
  const re = /\b([A-Z0-9]{4,24})\s+(?:\[\s*\d+\s*\]\s+)?\(\s*(\d{4}-\d{2}-\d{2} \d{1,2}:\d{2}) \(UTC([+-]\d{1,2})\)\s*—\s*(\d{4}-\d{2}-\d{2} \d{1,2}:\d{2}) \(UTC[+-]\d{1,2}\)\s*\)\s*(.*?)(?=\s+[A-Z0-9]{4,24}\s+(?:\[\s*\d+\s*\]\s+)?\(\s*\d{4}-|\s+(?:References|View or edit)\b|$)/g
  for (const m of text.matchAll(re)) {
    const end = utc(m[4]) - +m[3] * HOUR + 59_000
    if (end < now || out.some(c => c.code === m[1])) continue
    const rewards = [...m[5].matchAll(/(\d[\d,]*)\s+([A-Za-z][^\d]*?)(?=\s+\d|$)/g)].map(r => `${r[2].trim()} ×${r[1]}`).slice(0, 8)
    out.push({ code: m[1], rewards: rewards.length ? rewards : [`Until ${m[4]} (UTC${m[3]})`] })
  }
  return out
}

/** Frase destacada de la página ("Explore Fort Lymbo with him…") o, si no, el primer párrafo del correo oficial. */
export function ladsIntro(html: string): string | undefined {
  const raw = /lads-callout-content[^>]*>\s*<p>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? /Dear Deepspace Hunter,<\/p>\s*<p class="text">([\s\S]*?)(?:<br|<\/p>)/.exec(html)?.[1]
  if (!raw) return undefined
  const t = decode(raw.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
  // El correo de una reposición suele ser el aviso de cierre del original ("…will end in Nov. 30 at 04:59"): no describe el evento y confunde.
  if (/\bwill (?:end|be closed)\b|\bis ending\b/i.test(t)) return undefined
  return t.length > 320 ? `${t.slice(0, t.lastIndexOf(' ', 317))}…` : t || undefined
}

export interface LadsSeason { season: number; year: number; start: [number, number, number]; end: [number, number, number] }

/** Temporadas del Senior Hunter Contest: «<th>…Season 24</a></th><td>November 30, 2026</td><td>December 14, 2026</td>» (la tabla de cada año). */
export function ladsContestSeasons(html: string): LadsSeason[] {
  const day = (s: string): [number, number, number] | null => {
    const m = /([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/.exec(s)
    const mo = m ? MONTHS.findIndex(x => x.startsWith(m[1].toLowerCase().slice(0, 3))) : -1
    return m && mo >= 0 ? [+m[3], mo, +m[2]] : null
  }
  const out: LadsSeason[] = []
  for (const m of html.matchAll(/title="Hunter Contest\/(\d{4})\/Season (\d+)[^"]*"[^>]*>Season \d+<\/a>\s*<\/th>\s*<td>([^<]+)<\/td>\s*<td>([^<]+)/g)) {
    const start = day(m[3]), end = day(m[4])
    if (start && end && !out.some(s => s.year === +m[1] && s.season === +m[2])) out.push({ year: +m[1], season: +m[2], start, end })
  }
  return out
}

const BANNER = /Wish-Pool/i
const CHALLENGE = /Recurring|Hunter-Contest|Deepspace-Trial/i
const MINOR = /Sale|Spending|Drop-Rate-Up|Meow-Badge|Memory-Growth-Bonus|Shop/i
const LOGIN = /10-Days-With-You|Heartfelt-Gift|Login/i

export async function syncLads(gameId: string): Promise<GameSync> {
  const [main, codesHtml, contestHtml] = await Promise.allSettled([page('/wiki/Love_and_Deepspace_Wiki'), page('/wiki/Redemption_Codes'), page('/wiki/Hunter_Contest')])
  if (main.status === 'rejected') throw main.reason
  const blocks = ladsBlocks(main.value)
  if (!blocks.length) throw new Error('loveanddeepspace.wiki.gg: la portada no trae bloques con fechas')
  const now = Date.now()
  const events: GameEvent[] = []
  const offsets: Record<string, number> = {}
  let pages = 0
  for (const b of blocks) {
    const baseEnd = b.ends[BASE] ?? Object.values(b.ends)[0]
    if (baseEnd < now - DAY) continue
    const html = b.path && pages < MAX_PAGES ? (pages++, await page(b.path).catch(() => '')) : ''
    const period = html ? ladsPeriod(html, b.title) : null
    const kind: Kind = BANNER.test(b.label) ? 'banner' : CHALLENGE.test(b.label) ? 'challenge' : 'event'
    // Horas por región: el fin de la portada (UTC) y el inicio de la página en hora del servidor, pasado a UTC con la zona de esa región.
    const servers: Record<string, { start: string; end: string }> = {}
    for (const [r, end] of Object.entries(b.ends)) {
      if (!period) continue
      const off = Math.round((period[1] + 60_000 - end) / HOUR)
      offsets[r] = off
      servers[r] = { start: iso(period[0] - off * HOUR), end: iso(end - 1000) }
    }
    const own = servers[BASE] ?? Object.values(servers)[0]
    // Inicio de sesión: lo de cada día y el recuerdo del último día ("10 Days With You": un recuerdo 4★ el día 10).
    const items = kind === 'event' && html && LOGIN.test(b.label) ? [...ladsDayRewards(html), ...b.featured.map(f => ({ name: f.name, amount: 1, icon: f.icon }))]
      // Eventos que regalan un recuerdo (la historia secundaria): el recuerdo como recompensa.
      : kind === 'event' && /Story/i.test(b.label) ? b.featured.map(f => ({ name: f.name, amount: 1, icon: f.icon })) : []
    events.push({
      id: `${gameId}:${kind}:lads:${b.title}:${(own?.start ?? iso(baseEnd)).slice(0, 10)}`, gameId, kind, title: b.title, image: b.image,
      description: [`⟦d.ladsType|${b.label.replace(/-/g, ' ')}⟧`, html ? ladsIntro(html) : undefined].filter(Boolean).join('\n'),
      // Sin la página (o sin periodo en ella): fin exacto de la portada e inicio desconocido, 14 días antes ("≈").
      start: own?.start ?? iso(baseEnd - 14 * DAY), end: own?.end ?? iso(baseEnd - 1000),
      ...(own ? { servers } : { precision: 'approx' as const }),
      items, featured: kind === 'banner' ? b.featured.filter(f => (f.rarity ?? 5) >= 4) : [],
      pulls: pullsIn('lads', items.map(i => `${i.name} x${i.amount}`)).pulls, source: 'api',
      minor: kind === 'event' && MINOR.test(b.label) ? true : undefined,
    })
  }
  // Hunter Contest: la temporada vigente y las dos siguientes, de 05:00 del día de inicio a 04:59 del de fin (hora de cada servidor).
  if (contestHtml.status === 'fulfilled') {
    const zone = { ...OFFSETS, ...offsets }
    const seasons = ladsContestSeasons(contestHtml.value)
      .map(s => ({ s, startUtc: Date.UTC(s.start[0], s.start[1], s.start[2], 5), endUtc: Date.UTC(s.end[0], s.end[1], s.end[2], 4, 59, 59) }))
      .filter(x => x.endUtc - zone[BASE] * HOUR > now && x.endUtc > x.startUtc)
      .sort((a, b) => a.startUtc - b.startUtc)
    // Una temporada que la wiki alarga (la 23 de 2026 acaba el día en que empieza la 24) se corta al empezar la siguiente.
    for (const [i, { s, startUtc, endUtc }] of seasons.slice(0, 3).entries()) {
      const next = seasons[i + 1]?.startUtc
      const stop = next && next < endUtc ? next - 1000 : endUtc
      const servers: Record<string, { start: string; end: string }> = {}
      for (const r of Object.values(REGIONS)) servers[r] = { start: iso(startUtc - zone[r] * HOUR), end: iso(stop - zone[r] * HOUR) }
      events.push({
        id: `${gameId}:challenge:lads:hunter-contest:${s.year}-${s.season}`, gameId, kind: 'challenge', title: `Senior Hunter Contest · Season ${s.season}`,
        description: `⟦d.ladsContest|${s.season}⟧`, start: servers[BASE].start, end: servers[BASE].end, servers, items: [], featured: [], pulls: 0, source: 'api',
      })
    }
  }
  return { events, patches: [], codes: codesHtml.status === 'fulfilled' ? ladsCodes(codesHtml.value, now) : [] }
}

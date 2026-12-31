import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { evTitle, evTitleFull, t } from './i18n'
import { bannerArt, eventImage, faceOf, officialArt, splashOf, wallpaperOf } from './images'
import { KIND_LABEL, countdown, eventStatus, isSkipped, packByEnd, packRows, pullsBefore, trackedGames, verdict } from './logic'
import { TimerStrip } from './TimersPanel'
import { FILTER_ICON, GameAvatar, Img, Tag, TrMark, anyArt, cssVar, fmtDate, fmtEnd, fmtDateTime, ReorderList, ZoneTag, type Ctx } from './ui'
import { locale } from './i18n'
import { cssParallax } from './lite'
import type { AppState, Game, GameEvent, Kind } from './types'

const DAY = 86_400_000
const HOUR = 3_600_000
const ROW_H = 48
const KIND_ORDER: Kind[] = ['banner', 'event', 'challenge']
/** Títulos de las secciones (en plural), en el idioma actual. */
const SECTION_LABEL = {
  get banner() { return t('kindN.banner') },
  get event() { return t('kindN.event') },
  get challenge() { return t('kindN.challenge') },
} as Record<Kind, string>
const HEAD_H = 32
const AXIS_H = 52
/** La línea de tiempo no se extiende más allá de este horizonte (lo más lejano queda en la cuadrícula). */
const HORIZON_DAYS = 75
/** En la cuadrícula, cada sección muestra lo activo y lo que empieza en este plazo; el resto, bajo "Mostrar más". */
const SOON_DAYS = 14
const COLLAPSE_OVER = 12
const ZOOMS = [{ key: 'zoom.2w', ppd: 56 }, { key: 'zoom.6w', ppd: 28 }, { key: 'zoom.3m', ppd: 14 }] as const
type View = 'timeline' | 'grid'
/** Orden de la cuadrícula: lo que está en curso primero (por fin) y lo próximo después (por inicio), o todo por hora de fin. */
type Sort = 'start' | 'end'
/** La cuadrícula por juego o todos los juegos mezclados en una sola lista. */
type Group = 'game' | 'all'

const precLabel = (p: NonNullable<GameEvent['precision']>) => t(p === 'estimated' ? 'prec.estimated' : 'prec.approx')
// Hora aproximada: basta la etiqueta ("Hora aprox."); "Fechas reales, horas aproximadas" no aportaba nada (pedido del dueño, 12 nov 2026).
const precHint = (p: NonNullable<GameEvent['precision']>) => t(p === 'estimated' ? 'prec.estimatedHint' : 'prec.approx')

/** Tiñe la aurora del fondo con el color del juego que se está viendo (--glow); al salir la deja como estaba. */
function useGlow(game?: Game) {
  const [c, c2] = [game?.color, game?.color2]
  useEffect(() => {
    if (!c) return
    const root = document.documentElement.style
    root.setProperty('--glow', c)
    root.setProperty('--glow2', c2 ?? c)
    return () => { root.removeProperty('--glow'); root.removeProperty('--glow2') }
  }, [c, c2])
}

function useStored<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => {
    try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? fallback } catch { return fallback }
  })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* ignorar */ } }, [key, value])
  return [value, setValue] as const
}

/** true en pantallas de celular (ancho ≤ 700 px). */
export function useNarrow() {
  const q = '(max-width: 700px)'
  const [narrow, setNarrow] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setNarrow(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return narrow
}

interface Filters { kinds: Record<Kind, boolean>; hideDone: boolean; showMinor: boolean }
interface Fold { collapsed: string[]; toggle: (id: string) => void }

/** Elementos de los juegos que sigues que pasan los filtros. */
function filterEvents(state: AppState, f: Filters) {
  return state.events.filter(e => state.tracked.includes(e.gameId) && f.kinds[e.kind] && !(f.hideDone && state.done[e.id]) && (f.showMinor || !e.minor))
}

export default function TimelineTab(ctx: Ctx & { goMine: () => void; transition: (fn: () => void) => void; focusGame?: string; onFocused: () => void }) {
  const { state, games, now, open, goMine, transition, focusGame, onFocused } = ctx
  const narrow = useNarrow()
  // Solo se guarda la vista si la eliges tú; mientras tanto, cuadrícula en celular y línea en pantallas grandes.
  const [picked, setPicked] = useStored<View | null>('whengacha:view', null)
  const view: View = picked ?? (narrow ? 'grid' : 'timeline')
  const setView = setPicked
  const [zoom, setZoom] = useStored<number>('whengacha:zoom', narrow ? 0 : 1)
  // Filtros de "Mostrar" y de la vista: se guardan en este navegador (antes se perdían al recargar; aviso de una usuaria, 15 dic 2026).
  const [kinds, setKinds] = useStored<Record<Kind, boolean>>('whengacha:kinds', { event: true, banner: true, challenge: true })
  const [hideDone, setHideDone] = useStored<boolean>('whengacha:hideDone', false)
  const [showMinor, setShowMinor] = useStored<boolean>('whengacha:minor', false)
  const [sort, setSort] = useStored<Sort>('whengacha:sort', 'start')
  const [group, setGroup] = useStored<Group>('whengacha:group', 'game')
  // Línea de tiempo por hora de fin: compacta (por defecto) o una barra por fila (orden exacto).
  const [endRows, setEndRows] = useStored<boolean>('whengacha:endRows', false)
  // Los juegos aparecen siempre abiertos al entrar; se pueden cerrar mientras usas la app.
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [ordering, setOrdering] = useState(false)
  const [sheet, setSheet] = useState(false)
  const tracked = useMemo(() => trackedGames(games, state.tracked), [games, state.tracked])
  const hasMinor = state.events.some(e => e.minor && state.tracked.includes(e.gameId))
  const filters: Filters = { kinds, hideDone, showMinor }
  const activeFilters = KIND_ORDER.filter(k => !kinds[k]).length + (hideDone ? 1 : 0) + (showMinor ? 1 : 0) + (sort !== 'start' ? 1 : 0) + (group !== 'game' ? 1 : 0)

  // Ir a un juego (desde "Mis gachas" o el selector "Ir a…"): se despliega y se baja hasta su fila / sección.
  const jump = useCallback((id: string, done?: () => void) => {
    setCollapsed(c => c.filter(x => x !== id))
    return setTimeout(() => {
      document.getElementById(`g-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      done?.()
    }, 120)
  }, [])
  useEffect(() => {
    if (!focusGame) return
    const timer = jump(focusGame, onFocused)
    return () => clearTimeout(timer)
  }, [focusGame, onFocused, jump])

  const toggle = useCallback((id: string) => setCollapsed(c => (c.includes(id) ? c.filter(x => x !== id) : [...c, id])), [])
  const allFolded = tracked.length > 0 && tracked.every(g => collapsed.includes(g.id))

  if (!state.tracked.length)
    return (
      <div className="empty">
        <p>{t('tl.empty')}</p>
        <button className="btn primary" onClick={goMine}>{t('btn.choose')}</button>
      </div>
    )

  return (
    <>
      <EndingSoon state={state} games={games} now={now} open={open} showMinor={showMinor} />
      <TimerStrip state={state} setState={ctx.setState} games={games} now={now} goMine={goMine} />

      <div className="mbar">
        <div className="seg view" role="group" aria-label={t('view.aria')}>
          <button className={view === 'timeline' ? 'on' : ''} onClick={() => transition(() => setView('timeline'))}>{t('view.line')}</button>
          <button className={view === 'grid' ? 'on' : ''} onClick={() => transition(() => setView('grid'))}>{t('view.grid')}</button>
        </div>
        {/* Ir a un juego: botón de icono con su menú (el de idioma, `.lang-menu`, que las skins ya estilan). */}
        {tracked.length > 1 && !ordering && group !== 'all' && <GotoMenu games={tracked} state={state} onPick={id => jump(id)} />}
        <ZoneTag now={now} />
        <button className={`btn sm ghost fbtn ${activeFilters ? 'on' : ''}`} onClick={() => setSheet(true)} aria-haspopup="dialog">
          ☰ {t('filters.btn')}{activeFilters > 0 && <b className="badge">{activeFilters}</b>}
        </button>
      </div>
      {sheet && (
        <FilterSheet onClose={() => setSheet(false)} kinds={kinds} setKinds={setKinds} hideDone={hideDone} setHideDone={setHideDone}
          hasMinor={hasMinor} showMinor={showMinor} setShowMinor={setShowMinor} timeline={view === 'timeline'} zoom={zoom} setZoom={setZoom}
          sort={sort} setSort={setSort} group={group} setGroup={setGroup} endRows={endRows} setEndRows={setEndRows}
          allFolded={allFolded} onFold={() => setCollapsed(allFolded ? [] : tracked.map(g => g.id))}
          canOrder={tracked.length > 1} onOrder={() => { setSheet(false); setOrdering(true) }} />
      )}

      {ordering
        ? <ReorderList games={games} state={state} setState={ctx.setState} onDone={() => setOrdering(false)} />
        : view === 'timeline'
        ? <Gantt {...ctx} filters={filters} zoom={zoom} narrow={narrow} fold={{ collapsed, toggle }} sort={sort} group={group} endRows={endRows} />
        : group === 'all'
        ? <AllGrid {...ctx} filters={filters} sort={sort} />
        : <GridView {...ctx} filters={filters} fold={{ collapsed, toggle }} sort={sort} />}
    </>
  )
}

/* ---------- "Ir a…": botón de icono con la lista de juegos seguidos ---------- */
/**
 * Menú propio (antes un <select>: su lista la pinta el sistema, blanca y sin estilo). Usa `.lang-menu`, el del selector de idioma, para que cada
 * skin lo vista igual. Se coloca centrado bajo el botón y sin salirse de la pantalla; flechas/Inicio/Fin para moverse, Escape o tocar fuera cierra.
 */
function GotoMenu({ games, state, onPick }: { games: Game[]; state: AppState; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const [left, setLeft] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const W = 236

  useEffect(() => {
    if (!open) return
    const r = box.current!.getBoundingClientRect()
    const want = r.left + r.width / 2 - W / 2
    setLeft(Math.min(Math.max(want, 12), window.innerWidth - W - 12) - r.left)
    list.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); box.current?.querySelector<HTMLButtonElement>('.goto-btn')?.focus(); return }
      const items = [...(list.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
      const i = items.indexOf(document.activeElement as HTMLButtonElement)
      const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : null
      if (to === null || !items.length) return
      e.preventDefault()
      items[(to + items.length) % items.length].focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', keys)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', keys) }
  }, [open])

  return (
    <div className="goto-wrap" ref={box}>
      {/* Botón de la barra (`.btn`, así cada skin le da su forma) con texto y el color de acento de la skin (App.css, .goto-btn). */}
      <button className={`btn sm goto-btn ${open ? 'on' : ''}`} onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}
        title={t('goto.aria')} aria-label={t('goto.aria')}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 6h10M4 12h7M4 18h10" /><path d="M18 8v10m-3-3 3 3 3-3" />
        </svg>
        <span className="goto-t">{t('goto.label')}</span>
        <svg className="goto-caret" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 4.5 6 7.5 9 4.5" /></svg>
      </button>
      {open && (
        <ul className="lang-menu goto-menu" role="menu" aria-label={t('goto.aria')} ref={list} style={{ left, right: 'auto', width: W }}>
          <li className="goto-title" role="presentation">{t('goto.label')}</li>
          {games.map(g => (
            <li key={g.id} role="none">
              <button role="menuitem" onClick={() => { setOpen(false); onPick(g.id) }}>
                <GameAvatar game={g} state={state} size={26} />
                <span>{g.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ---------- Resumen: lo que termina en las próximas 72 horas ---------- */
function EndingSoon({ state, games, now, open, showMinor }: Pick<Ctx, 'state' | 'games' | 'now' | 'open'> & { showMinor: boolean }) {
  const items = state.events
    .filter(e => state.tracked.includes(e.gameId) && !state.done[e.id] && !e.open && (showMinor || !e.minor)
      && +new Date(e.start) <= now && +new Date(e.end) > now && +new Date(e.end) - now <= 72 * HOUR)
    .sort((a, b) => +new Date(a.end) - +new Date(b.end))
    .slice(0, 14)
  const gameOf = (id: string) => games.find(g => g.id === id)
  const [expanded, setExpanded] = useState(false)
  return (
    <section className="soon-strip" aria-label={t('soon.title')}>
      <h3>
        <span className="soon-ttl">{t('soon.title')} {items.length > 0 && <small className="count-pill">{items.length}</small>}</span>
        {items.length > 1 && (
          // Mismo botón que "Ir a…" (`.btn.goto-btn`: acento de la skin y la forma que cada skin da a `.btn`), con su flechita.
          // En pantallas estrechas solo la flechita (App.css): con el texto no cabía junto al título y bajaba a otra línea.
          <button className={`btn sm goto-btn soon-more ${expanded ? 'on' : ''}`} onClick={() => setExpanded(x => !x)} aria-expanded={expanded}
            aria-label={expanded ? t('soon.collapse') : t('soon.expand')} title={expanded ? t('soon.collapse') : t('soon.expand')}>
            <span className="soon-more-t">{expanded ? t('soon.collapse') : t('soon.expand')}</span>
            <svg className="goto-caret" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 4.5 6 7.5 9 4.5" /></svg>
          </button>
        )}
      </h3>
      {items.length === 0
        ? <p className="muted">{t('soon.none')}</p>
        : (
          <div className={`soon-list ${expanded ? 'open' : ''}`}>
            {items.map(e => {
              const g = gameOf(e.gameId)
              const left = +new Date(e.end) - now
              const img = e.kind === 'banner' ? bannerArt(e) : eventImage(e)
              return (
                <button key={e.id} className={`soon-card ${left < 24 * HOUR ? 'urgent' : ''}`} style={cssVar(g)} onClick={() => open(e)} title={evTitleFull(e)}>
                  <Img className="soon-img" src={img} />
                  <span className="soon-txt"><b><TrMark e={e} />{evTitle(e)}</b><small>{g?.short} · {KIND_LABEL[e.kind]}</small></span>
                  <em>{countdown(left)}</em>
                </button>
              )
            })}
          </div>
        )}
    </section>
  )
}

/* ---------- Línea de tiempo ---------- */
/**
 * Recorte de la línea de "hoy": se interrumpe a la altura de los títulos de sección (BANNERS, EVENTOS…), que antes quedaban tachados.
 * Es un `clip-path` en px, con margen a los lados, para no cortar el brillo ni los adornos que cada skin le pone a la línea.
 */
function lineGaps(tops: number[]): string | undefined {
  if (!tops.length) return undefined
  const end = '100%'
  const cuts = tops.map(y => [`${y + 3}px`, `${y + HEAD_H - 3}px`])
  const from = ['-20px', ...cuts.map(c => c[1])], to = [...cuts.map(c => c[0]), end]
  return `polygon(${from.map((a, i) => `-20px ${a}, 22px ${a}, 22px ${to[i]}, -20px ${to[i]}`).join(', ')})`
}

function FoldButton({ folded, onClick, name }: { folded: boolean; onClick: () => void; name: string }) {
  return (
    <button className="fold" onClick={onClick} aria-expanded={!folded} aria-label={t(folded ? 'fold.expand' : 'fold.collapse', { name })} title={t(folded ? 'fold.expandT' : 'fold.collapseT')}>
      {folded ? '▸' : '▾'}
    </button>
  )
}

/** Carril "Todos tus juegos" de la línea de tiempo (Agrupar → Todo junto). */
const ALL_LANE = 'all'

function Gantt({ state, games, now, open, filters, zoom, narrow, fold, sort, group, endRows }: Ctx & { filters: Filters; zoom: number; narrow: boolean; fold: Fold; sort: Sort; group: Group; endRows: boolean }) {
  const ppd = ZOOMS[zoom].ppd
  const box = useRef<HTMLDivElement>(null)
  const [laneId, setLaneId] = useState<string>()
  // Móvil: columna de 48 px (antes 64) con avatar de 30: las barras ganan sitio, que es lo que importa en una pantalla estrecha.
  const labelW = narrow ? 48 : 176
  const t0 = new Date(now - 3 * DAY).setHours(0, 0, 0, 0)
  const horizon = now + HORIZON_DAYS * DAY
  const visible = useMemo(
    () => filterEvents(state, filters).filter(e => +new Date(e.end) > t0 && +new Date(e.start) < horizon),
    [state, filters, t0, horizon],
  )
  const tEnd = Math.min(Math.max(now + 45 * DAY, ...visible.map(e => +new Date(e.end))), horizon)
  const days = Math.ceil((tEnd - t0) / DAY) + 2
  const width = days * ppd
  const x = (tm: number) => ((tm - t0) / DAY) * ppd

  const tracked = trackedGames(games, state.tracked)
  useGlow(tracked.find(g => g.id === laneId) ?? tracked[0])
  // Un carril por juego o, con "Todo junto", uno solo con todo (cada barra con el color y el nombre corto de su juego).
  const lanes: { id: string; game?: Game }[] = group === 'all' ? [{ id: ALL_LANE }] : tracked.map(g => ({ id: g.id, game: g }))
  const pack = (items: GameEvent[]) => (sort === 'end' ? packByEnd(items, endRows) : packRows(items))
  const gameOf = (id: string) => games.find(g => g.id === id)
  const weeks: number[] = []
  const first = new Date(t0)
  first.setDate(first.getDate() + ((8 - first.getDay()) % 7 || 7))
  for (let tm = +first; tm < t0 + days * DAY; tm += 7 * DAY) weeks.push(tm)
  const tEndAll = t0 + days * DAY
  const months: { tm: number; label: string }[] = []
  for (const m = new Date(t0); +m < tEndAll; m.setMonth(m.getMonth() + 1, 1), m.setHours(0, 0, 0, 0))
    months.push({ tm: Math.max(+m, t0), label: m.toLocaleDateString(locale(), { month: 'long', year: +m.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric' }) })

  return (
    <>
      <div className="tl" ref={box} onScroll={() => {
        const el = box.current
        if (!el) return
        let cur: string | undefined
        for (const g of lanes) { const l = document.getElementById(`g-${g.id}`); if (l && l.offsetTop <= el.scrollTop + AXIS_H + 60) cur = g.id }
        setLaneId(cur)
      }} style={{ '--label-w': `${labelW}px` } as React.CSSProperties}>
        <div className="tl-inner" style={{ width: labelW + width }}>
          <div className="tl-axis">
            <div className="tl-corner" />
            <div className="tl-track axis" style={{ width }}>
              {months.map((m, i) => {
                const next = months[i + 1]?.tm ?? tEndAll
                return <span key={m.tm} className="month" style={{ left: x(m.tm), width: x(next) - x(m.tm) }}><b>{m.label}</b></span>
              })}
              {weeks.filter(w => Math.abs(x(w) - x(now)) > 34).map(w => <span key={w} className="tick" style={{ left: x(w) }}>{fmtDate(w)}</span>)}
              <span className="today-flag" style={{ left: x(now) }}>{t('today')}<span className="today-date"> · {fmtDate(now)}</span></span>
            </div>
          </div>

          {lanes.map(({ id, game: g }) => {
            const mine = g ? visible.filter(e => e.gameId === g.id) : visible
            const folded = fold.collapsed.includes(id)
            let y = 26
            const sections = folded ? [] : KIND_ORDER.flatMap(k => {
              const packed = pack(mine.filter(e => e.kind === k))
              if (!packed.length) return []
              const rows = Math.max(...packed.map(p => p.row + 1))
              const sec = { k, packed, top: y, height: HEAD_H + rows * ROW_H + 14 }
              y += sec.height
              return [sec]
            })
            const patches = g ? state.patches.filter(p => p.gameId === g.id && +new Date(p.date) > t0 && +new Date(p.date) < tEnd) : []
            const name = g?.name ?? t('group.allTitle')
            return (
              <div key={id} id={`g-${id}`} className={`tl-lane ${folded ? 'folded' : ''} ${g ? '' : 'all-lane'}`} style={g ? cssVar(g) : undefined}>
                <div className="tl-label">
                  <div className="tl-label-in">
                    {g ? <GameAvatar game={g} state={state} size={narrow ? 30 : 36} /> : <span className="all-ico" aria-hidden>{FILTER_ICON.event}</span>}
                    {!narrow && <span><strong>{g?.short ?? name}</strong>{g && <small>{name}</small>}</span>}
                    <FoldButton folded={folded} onClick={() => fold.toggle(id)} name={name} />
                  </div>
                </div>
                <div className="tl-track" style={{ width, height: folded ? 48 : Math.max(y, 26 + ROW_H) }}>
                  {weeks.map(w => <i key={w} className="grid-line" style={{ left: x(w) }} />)}
                  {months.map(m => <i key={m.tm} className="grid-line month-line" style={{ left: x(m.tm) }} />)}
                  {months.map((m, i) => i % 2 ? <i key={`b${m.tm}`} className="month-band" style={{ left: x(m.tm), width: x(months[i + 1]?.tm ?? tEndAll) - x(m.tm) }} /> : null)}
                  <i className="now-line" style={{ left: x(now), clipPath: lineGaps(sections.map(s => s.top)) }} />
                  {folded && <span className="lane-empty">{t('lane.folded', { n: mine.length })}</span>}
                  {!folded && patches.map(p => (
                    <span key={p.id} className={`patch-mark ${p.estimated ? 'est' : ''}`} style={{ left: x(+new Date(p.date)) }}
                      title={t(p.estimated ? 'patch.markEst' : 'patch.mark', { v: p.version, date: fmtDate(p.date) })}>
                      ◆ v{p.version}
                    </span>
                  ))}
                  {!folded && !sections.length && <span className="lane-empty">{t('lane.none')}</span>}
                  {sections.map(sec => (
                    <div key={sec.k} className={`sec-band ${sec.k}`} style={{ top: sec.top, height: sec.height }}>
                      <span className="sec-title"><span className="sec-ico">{FILTER_ICON[sec.k]}</span>{SECTION_LABEL[sec.k]} · {sec.packed.length}</span>
                    </div>
                  ))}
                  {sections.flatMap(sec => sec.packed.map(({ item: e, row }) =>
                    <Bar key={e.id} e={e} top={sec.top + HEAD_H + row * ROW_H} x={x} maxX={width} now={now} done={!!state.done[e.id]} open={open} game={g ? undefined : gameOf(e.gameId)} />))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}

/** "3 nov 20:00" en la zona del navegador, sin abreviatura de zona (la barra tiene poco sitio; la zona está en el selector de la cabecera). */
const fmtShort = (ms: number) => new Date(ms).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** `game`: solo en el carril "Todos tus juegos": la barra toma el color de su juego y lleva su nombre corto delante del título. */
function Bar({ e, top, x, maxX, now, done, open, game }: { e: GameEvent; top: number; x: (tm: number) => number; maxX: number; now: number; done: boolean; open: (e: GameEvent) => void; game?: Game }) {
  const s = +new Date(e.start), en = +new Date(e.end)
  const left = Math.max(0, x(s))
  const w = Math.max(14, Math.min(x(en), maxX) - left)
  const faces = e.featured.map(f => ({ f, src: faceOf(e.gameId, f) })).filter(v => v.src).slice(0, 3)
  const img = e.kind === 'banner' ? bannerArt(e) : eventImage(e)
  // Lo transcurrido, medido sobre la barra dibujada (que se recorta al rango visible), para que el relleno acabe justo en la línea de "hoy".
  const hit = s < now && en > now ? Math.min(w, Math.max(0, x(now) - left)) : 0
  const pct = hit && !e.open ? (hit / w) * 100 : 0
  const state = s > now ? t('bar.startsIn', { t: countdown(s - now) }) : en > now ? t('bar.endsIn', { t: countdown(en - now) }) : t('bar.ended')
  // Tooltip: fechas completas con zona. Barra: fechas cortas (la zona ya está en el selector de arriba) y el estado coloreado por urgencia.
  const range = e.open ? `${fmtDate(s)} → ${t('time.open')}` : `${fmtDateTime(s)} → ${fmtEnd(e)} · ${state}`
  const short = e.open ? `${fmtDate(s)} → ${t('time.open')}` : `${fmtShort(s)} → ${e.precision ? '≈ ' : ''}${fmtShort(en)}`
  const left_ = en - now
  const urgency = s > now ? 'upcoming' : en <= now ? 'ended' : e.open ? '' : left_ < DAY ? 'urgent' : left_ < 3 * DAY ? 'soon' : ''
  // Barra estrecha de algo en curso (se acaba pronto): una pastilla con lo que queda ("18h", "1d") para que no se pierda entre el texto
  // recortado. Solo la primera unidad de la cuenta atrás: cabe en barras de ~28 px.
  // Se decide por el sitio que le queda al texto, no por el ancho total: con 2–3 retratos (Uma, FGO) "quedan 5d 16h" ya no cabía en barras de
  // 150–220 px y salía "quedan…". Medidas de App.css (comprobadas en el navegador): relleno 12 px a cada lado; caras de 30 px con margen -10 px y
  // el hueco de 8 px de la fila entre cada una (-2 por cara de más), +6 tras la última y otro hueco de 8 antes del texto; sin caras, la miniatura de
  // 30 px. El texto pequeño (.7rem) ocupa unos 6 px por carácter ("quedan 2d 22h" = 76 px).
  const lead = 12 + (faces.length ? faces.length * 30 - (faces.length - 1) * 2 + 6 : 30) + 8
  const fits = w - lead - 12 >= state.length * 6
  const chip = s < now && en > now && !e.open && (w < 150 || !fits) ? countdown(left_).split(' ')[0] : ''
  return (
    <button
      className={`bar ${e.kind} ${done ? 'done' : ''} ${en < now ? 'past' : ''} ${s < now && en > now ? 'live' : ''} ${e.precision ? 'est' : ''} ${e.open ? 'open' : ''} ${urgency === 'urgent' || urgency === 'soon' ? urgency : ''}${chip ? ' has-chip' : ''}`}
      // --p: dónde cruza la línea de "hoy" la barra en curso, en px desde su borde (lo usan las skins para dibujar ahí efectos); --pn, un
      // número sin unidad que cambia de una barra a otra (para desfasar animaciones).
      style={{ ...(game && cssVar(game)), left, width: w, top, ...(hit > 0 && { '--p': `${Math.round(hit)}px`, '--pn': Math.round(s / 3.6e6) % 97 }) } as React.CSSProperties}
      onClick={() => open(e)}
      title={`${game ? `${game.name} · ` : ''}${evTitleFull(e)}\n${range}${e.pulls ? `\n${t('pulls.about', { n: e.pulls })}` : ''}${e.precision ? `\n≈ ${precHint(e.precision)}` : ''}`}
    >
      <span className="bar-clip">
        {img && <Img className="bar-bg" src={img} />}
        {pct > 0 && <i className="bar-prog" style={{ width: `${pct}%` }} />}
      </span>
      {w >= 70 && <span className="bar-in">
        {faces.length ? faces.map(v => <Img key={v.f.name} className="face" src={v.src} />) : <Img className="thumb" src={img} />}
        <span className="bar-txt">
          <b>{e.precision && '≈ '}{done && '✓ '}{game && <span className="bar-game">{game.short} · </span>}<TrMark e={e} />{evTitle(e)}</b>
          {/* Primero el estado (lo que más importa): si falta sitio se recortan las fechas, no el "quedan…". */}
          {w > 90 && !chip && <small>{!e.open && <><span className={`when ${urgency}`}>{state}</span>{w > 130 && ' · '}</>}{(w > 130 || e.open) && short}</small>}
        </span>
        {e.pulls > 0 && w > 260 && <em>~{e.pulls}✦</em>}
      </span>}
      {chip && w >= 26 && <span className={`bar-left ${urgency}`} aria-label={state}>{chip}</span>}
    </button>
  )
}

/* ---------- Cuadrícula por juego, con fondo que cambia al scrollear ---------- */
const byWhen = (now: number) => (a: GameEvent, b: GameEvent) => {
  const ua = eventStatus(a, now) === 'upcoming', ub = eventStatus(b, now) === 'upcoming'
  return Number(ua) - Number(ub) || +new Date(ua ? a.start : a.end) - +new Date(ub ? b.start : b.end)
}
/** Por hora de fin (lo que acaba antes, arriba); los que no tienen fin anunciado, al final. */
const byEnd = (a: GameEvent, b: GameEvent) => Number(!!a.open) - Number(!!b.open) || +new Date(a.end) - +new Date(b.end) || +new Date(a.start) - +new Date(b.start)
const sorter = (sort: Sort, now: number) => (sort === 'end' ? byEnd : byWhen(now))

/** Cuántas tarjetas se ven en la lista mezclada antes de "Mostrar más". */
const ALL_SHOWN = 24

/** Todos los juegos en una sola lista (pedido de una usuaria, 15 dic 2026), ordenada por inicio o por hora de fin. */
function AllGrid({ state, games, now, open, filters, sort }: Ctx & { filters: Filters; sort: Sort }) {
  const tracked = useMemo(() => trackedGames(games, state.tracked), [games, state.tracked])
  const [more, setMore] = useState(false)
  useGlow(tracked[0])
  const list = useMemo(() => filterEvents(state, filters).filter(e => eventStatus(e, now) !== 'ended').sort(sorter(sort, now)), [state, filters, now, sort])
  const shown = more ? list : list.slice(0, ALL_SHOWN)
  const live = list.filter(e => eventStatus(e, now) === 'active').length
  const gameOf = (id: string) => games.find(g => g.id === id)
  return (
    <div className="gsecs all-list">
      <section className="gsec" style={tracked[0] ? cssVar(tracked[0]) : undefined}>
        <header className="gsec-head">
          <div className="grow"><h2>{t('group.allTitle')}</h2><small>{t('grid.counts', { a: live, u: list.length - live })} · {t(sort === 'end' ? 'sort.end' : 'sort.start')}</small></div>
        </header>
        {!list.length && <p className="muted">{t('grid.none')}</p>}
        <div className="grid">
          {shown.map((e, i) => {
            const g = gameOf(e.gameId)
            return g ? <EventCard key={e.id} e={e} g={g} i={i} now={now} done={!!state.done[e.id]} open={open} left={pullsBefore(e, state, g, now)?.total} skipped={isSkipped(e, state.skipped)} /> : null
          })}
        </div>
        {list.length > ALL_SHOWN && (
          <div className="more-row">
            <button className="btn ghost" onClick={() => setMore(m => !m)}>{more ? t('grid.less') : t('grid.more', { n: list.length - ALL_SHOWN })}</button>
          </div>
        )}
      </section>
    </div>
  )
}

function GridView({ state, games, now, open, filters, fold, sort }: Ctx & { filters: Filters; fold: Fold; sort: Sort }) {
  const tracked = useMemo(() => trackedGames(games, state.tracked), [games, state.tracked])
  const [active, setActive] = useState<string | undefined>(tracked[0]?.id)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  useGlow(tracked.find(g => g.id === active) ?? tracked[0])
  const wall = useRef<HTMLDivElement>(null)
  const secs = useRef(new Map<string, HTMLElement>())
  const ids = tracked.map(g => g.id).join()
  const events = useMemo(() => filterEvents(state, filters).filter(e => eventStatus(e, now) !== 'ended'), [state, filters, now])

  // El juego cuya sección cruza la mitad de la pantalla pasa a ser el activo.
  useEffect(() => {
    const io = new IntersectionObserver(entries => {
      for (const en of entries) if (en.isIntersecting) setActive((en.target as HTMLElement).dataset.game)
    }, { rootMargin: '-45% 0px -50% 0px' })
    secs.current.forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [ids])

  // Parallax suave del fondo con el scroll. En modo ligero (móviles y equipos modestos) lo hace CSS con una animación ligada al scroll
  // (lite.css), sin JS en cada scroll; aquí solo si no hay soporte.
  useEffect(() => {
    if (cssParallax()) return
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => wall.current?.style.setProperty('--sy', String(Math.min(window.scrollY, 4000))))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf) }
  }, [])

  return (
    <>
      <div className="wall" ref={wall} aria-hidden>
        {tracked.map(g => {
          const src = wallpaperOf(g.id) || officialArt(g.id) || anyArt(state, g.id)
          return (
            <div key={g.id} className={`wall-layer ${g.id === active ? 'on' : ''}`} style={cssVar(g)}>
              <div className="wall-pan"><Img src={src} /></div>
              <span className="wall-tint" />
            </div>
          )
        })}
      </div>
      <div className="gsecs">
        {tracked.map(g => {
          const list = events.filter(e => e.gameId === g.id).sort(sorter(sort, now))
          const live = list.filter(e => eventStatus(e, now) === 'active').length
          const folded = fold.collapsed.includes(g.id)
          return (
            <section key={g.id} id={`g-${g.id}`} className={`gsec ${folded ? 'folded' : ''}`} style={cssVar(g)} data-game={g.id}
              ref={el => { if (el) secs.current.set(g.id, el); else secs.current.delete(g.id) }}>
              <header className="gsec-head">
                <GameAvatar game={g} state={state} size={44} />
                <div className="grow"><h2>{g.name}</h2><small>{t('grid.counts', { a: live, u: list.length - live })}</small></div>
                <FoldButton folded={folded} onClick={() => fold.toggle(g.id)} name={g.name} />
              </header>
              {!folded && !list.length && <p className="muted">{t('grid.none')}</p>}
              {!folded && KIND_ORDER.map(k => {
                const items = list.filter(e => e.kind === k)
                if (!items.length) return null
                const key = `${g.id}:${k}`
                const soon = items.filter(e => eventStatus(e, now) === 'active' || +new Date(e.start) - now <= SOON_DAYS * DAY)
                // "Mostrar más" deja ver lo que empieza más tarde; ordenado por fin no está necesariamente al final, así que se recorta igual por número.
                const trim = items.length > COLLAPSE_OVER && !expanded[key]
                const shown = trim ? items.slice(0, Math.max(soon.length, 6)) : items
                const hidden = items.length - shown.length
                // Los banners con splash art son tarjetas altas: toda la sección usa el mismo tamaño alto.
                const tall = k === 'banner' && items.some(e => splashOf(e.gameId, e.featured[0]))
                return (
                  <div key={k} className={`kind-group ${k} ${tall ? 'tall' : ''}`}>
                    <h3 className="kind-head"><span className="sec-ico">{FILTER_ICON[k]}</span>{SECTION_LABEL[k]} <small>{items.length}</small></h3>
                    <div className="grid">
                      {shown.map((e, i) => <EventCard key={e.id} e={e} g={g} i={i} now={now} done={!!state.done[e.id]} open={open} left={pullsBefore(e, state, g, now)?.total} skipped={isSkipped(e, state.skipped)} />)}
                    </div>
                    {(hidden > 0 || (expanded[key] && items.length > COLLAPSE_OVER)) && (
                      <div className="more-row">
                        <button className="btn ghost" onClick={() => setExpanded(s => ({ ...s, [key]: !s[key] }))}>
                          {hidden > 0 ? t('grid.more', { n: hidden }) : t('grid.less')}
                        </button>
                        {hidden > 0 && <small className="muted">{t('grid.moreHint', { d: SOON_DAYS })}</small>}
                      </div>
                    )}
                  </div>
                )
              })}
            </section>
          )
        })}
      </div>
    </>
  )
}

/** Progreso del evento: cuánto de su duración ya pasó (vacío si aún no empieza). */
function Progress({ e, now }: { e: GameEvent; now: number }) {
  if (e.open) return null
  const s = +new Date(e.start), en = +new Date(e.end)
  const upcoming = now < s
  const pct = upcoming ? 0 : Math.min(100, Math.max(0, ((now - s) / (en - s)) * 100))
  const left = (en - now) / DAY
  const urgent = !upcoming && (pct >= 80 || left < 2)
  return (
    <div className={`prog ${upcoming ? 'wait' : ''} ${urgent ? 'urgent' : ''}`} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}
      aria-label={t('prog.aria', { title: evTitle(e) })} title={upcoming ? t('prog.notStarted') : t('prog.elapsed', { p: Math.round(pct) })}>
      <div className="prog-bar"><i style={{ width: `${pct}%` }} /></div>
      <span>{upcoming ? t('prog.upcoming') : `${Math.round(pct)}%`}</span>
    </div>
  )
}

interface SheetProps {
  onClose: () => void
  kinds: Record<Kind, boolean>; setKinds: React.Dispatch<React.SetStateAction<Record<Kind, boolean>>>
  hideDone: boolean; setHideDone: (v: boolean) => void
  hasMinor: boolean; showMinor: boolean; setShowMinor: (v: boolean) => void
  timeline: boolean; zoom: number; setZoom: (z: number) => void
  sort: Sort; setSort: (v: Sort) => void
  group: Group; setGroup: (v: Group) => void
  endRows: boolean; setEndRows: (v: boolean) => void
  allFolded: boolean; onFold: () => void
  canOrder: boolean; onOrder: () => void
}

function SheetOpt({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button className={`fopt ${on ? 'on' : ''}`} onClick={onClick} aria-pressed={on}>{children}</button>
}

/** Filtros y ajustes de la lista en una hoja que sube desde abajo (celular), en vez de apilarlos arriba. */
function FilterSheet(p: SheetProps) {
  const { onClose } = p
  useEffect(() => {
    const onKey = (k: KeyboardEvent) => k.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={t('filters.btn')} onClick={e => e.stopPropagation()}>
        <div className="sheet-grip" aria-hidden />
        <h3>{t('filters.show')}</h3>
        <div className="fopts">
          {KIND_ORDER.map(k => <SheetOpt key={k} on={p.kinds[k]} onClick={() => p.setKinds(s => ({ ...s, [k]: !s[k] }))}>{FILTER_ICON[k]}<span>{SECTION_LABEL[k]}</span></SheetOpt>)}
        </div>
        <h3>{t('filters.more')}</h3>
        <div className="fopts">
          <SheetOpt on={p.hideDone} onClick={() => p.setHideDone(!p.hideDone)}>{FILTER_ICON.hideDone}<span>{t('f.hideDone')}</span></SheetOpt>
          {p.hasMinor && <SheetOpt on={p.showMinor} onClick={() => p.setShowMinor(!p.showMinor)}>{FILTER_ICON.minor}<span>{t('f.minor')}</span></SheetOpt>}
        </div>
        <h3>{t('filters.sort')}</h3>
        <div className="seg sortseg" role="group" aria-label={t('filters.sort')}>
          {(['start', 'end'] as const).map(v => <button key={v} className={p.sort === v ? 'on' : ''} aria-pressed={p.sort === v} onClick={() => p.setSort(v)}>{t(`sort.${v}`)}</button>)}
        </div>
        {/* En la línea de tiempo, por hora de fin: compacta o una barra por fila (orden exacto). */}
        {p.timeline && p.sort === 'end' && (
          <div className="fopts sort-rows">
            <SheetOpt on={p.endRows} onClick={() => p.setEndRows(!p.endRows)}>{FILTER_ICON.minor}<span>{t('sort.rows')}</span></SheetOpt>
          </div>
        )}
        <h3>{t('filters.group')}</h3>
        <div className="seg sortseg" role="group" aria-label={t('filters.group')}>
          {(['game', 'all'] as const).map(v => <button key={v} className={p.group === v ? 'on' : ''} aria-pressed={p.group === v} onClick={() => p.setGroup(v)}>{t(`group.${v}`)}</button>)}
        </div>
        {p.timeline && (
          <>
            <h3>{t('filters.zoom')}</h3>
            <div className="seg zoom" role="group" aria-label={t('zoom.aria')}>
              {ZOOMS.map((z, i) => <button key={z.key} className={i === p.zoom ? 'on' : ''} onClick={() => p.setZoom(i)}>{t(z.key)}</button>)}
            </div>
          </>
        )}
        <div className="sheet-actions">
          <button className="btn sm ghost" onClick={p.onFold}>{p.allFolded ? t('jump.unfold') : t('jump.fold')}</button>
          {p.canOrder && <button className="btn sm ghost" onClick={p.onOrder}>⇅ {t('order.btn')}</button>}
          <button className="btn sm soft" onClick={onClose}>{t('order.done')}</button>
        </div>
      </div>
    </div>
  )
}

function Precision({ e }: { e: GameEvent }) {
  return e.precision ? <span className="prec" title={precHint(e.precision)}>≈ {precLabel(e.precision)}</span> : null
}

function EventCard({ e, g, i, now, done, open, left, skipped }: { e: GameEvent; g: Game; i: number; now: number; done: boolean; open: (e: GameEvent) => void; left?: number; skipped?: boolean }) {
  // Omitido en las tiradas (sorteo, invitación o quitado a mano): su veredicto ("Imprescindible" por 30 tiradas que casi nadie consigue) no vale.
  const v = skipped && e.kind !== 'banner' && eventStatus(e, now) !== 'ended' ? { label: t('skip.tag'), tone: 'off' as const } : verdict(e, now, g)
  const st = eventStatus(e, now)
  const stagger = { '--i': Math.min(i, 12) } as React.CSSProperties
  const when = st === 'upcoming' ? t('card.startsIn', { t: countdown(+new Date(e.start) - now) }) : e.open ? t('time.open') : t('card.endsIn', { t: countdown(+new Date(e.end) - now) })
  const f0 = e.featured[0]
  const splash = e.kind === 'banner' ? splashOf(e.gameId, f0) : undefined

  if (splash) {
    return (
      <article className={`bcard ${done ? 'done' : ''}`} style={{ ...cssVar(g), ...stagger }} onClick={() => open(e)} tabIndex={0} onKeyDown={k => k.key === 'Enter' && open(e)}>
        <Img className={`splash ${e.gameId}`} src={splash} />
        <div className="bcard-fade" />
        <div className="bcard-top">
          <span className="stars">{'★'.repeat(f0?.rarity && f0.rarity > 0 && f0.rarity <= 6 ? f0.rarity : 5)}</span>
          <Tag tone={st === 'upcoming' ? 'mid' : 'great'}>{st === 'upcoming' ? t('st.upcoming') : t('st.active')}</Tag>
        </div>
        <div className="bcard-info">
          <small>{g.short} · {KIND_LABEL.banner}{f0?.tag ? ` · ${f0.tag}` : ''} <Precision e={e} /></small>
          <h3><TrMark e={e} />{evTitle(e)}</h3>
          <div className="bcard-meta">
            <span>{when}</span>
            <span className="muted">{fmtDate(e.start)} → {e.open ? t('time.open') : fmtEnd(e)}</span>
          </div>
          {left !== undefined && <div className="pull-left">{t('pull.left', { n: left })}</div>}
          <Progress e={e} now={now} />
          {e.featured.length > 1 && (
            <div className="bcard-others">
              {e.featured.slice(1, 4).map(f => <Img key={f.name} src={faceOf(e.gameId, f)} />)}
            </div>
          )}
        </div>
      </article>
    )
  }

  const img = e.kind === 'banner' ? bannerArt(e) : eventImage(e)
  const faces = e.featured.map(f => faceOf(e.gameId, f)).filter(Boolean) as string[]
  return (
    <article className={`ecard ${done ? 'done' : ''} ${e.kind === 'banner' && e.gameId === 'uma' && e.image ? 'bnr' : ''}`} style={{ ...cssVar(g), ...stagger }} onClick={() => open(e)} tabIndex={0} onKeyDown={k => k.key === 'Enter' && open(e)}>
      <div className="ecard-img">
        {faces.length > 0 && !e.image ? <div className="ecard-faces">{faces.slice(0, 3).map(s => <Img key={s} src={s} />)}</div> : <Img src={img} />}
        <div className="fade" />
        {v.label && <Tag tone={v.tone}>{v.label}</Tag>}
        {faces.length > 0 && e.image && <div className="mini-faces">{faces.slice(0, 3).map(s => <Img key={s} src={s} />)}</div>}
      </div>
      <div className="ecard-body">
        <small>{g.short} · {KIND_LABEL[e.kind]} <Precision e={e} /></small>
        <h4>{done ? '✓ ' : ''}<TrMark e={e} />{evTitle(e)}</h4>
        <p className="muted">{fmtDate(e.start)} → {e.open ? t('time.open') : fmtEnd(e)}</p>
        <p><strong>{when}</strong>{e.pulls > 0 && <span className={`muted ${skipped ? 'skipped-pulls' : ''}`}> · {t('pulls.about', { n: e.pulls })}</span>}</p>
        {left !== undefined && <p className="pull-left">{t('pull.left', { n: left })}</p>}
        <Progress e={e} now={now} />
      </div>
    </article>
  )
}

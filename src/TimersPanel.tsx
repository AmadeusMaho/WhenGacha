import { useState } from 'react'
import { t } from './i18n'
import { countdown, trackedGames } from './logic'
import { doneValue, isCustomGame, isDone, isOverdue, makeGroup, newTimerId, nextDue, sortTimers } from './timers'
import { GameAvatar, cssVar, fmtDateTime, type Ctx } from './ui'
import type { Game, Repeat, Timer } from './types'

/**
 * Temporizadores y recordatorios propios (pedido de una usuaria, 15 dic 2026): de una vez, repetidos (cada día, semana, mes, cada N horas o días)
 * o fijos sin fecha. Se agrupan por juego (los que sigues) o por "juegos" propios para lo que no es un gacha (`customGames`, id `custom-…`).
 * Todo vive en el estado local (localStorage); los avisos van por notify.ts (`timerAlerts`).
 */

const REPEATS: Repeat[] = ['once', 'daily', 'weekly', 'monthly', 'hours', 'days', 'none']
const COLORS = ['#f472b6', '#38bdf8', '#fbbf24', '#34d399', '#a78bfa', '#fb7185']
const NEW_GROUP = '__new'

type SetState = Ctx['setState']

/** "2026-12-15T18:00" para <input type="datetime-local"> (hora local). */
function localInput(ms: number) {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function repeatLabel(tm: Timer) {
  if (tm.repeat === 'hours') return t('rep.everyH', { n: tm.every ?? 1 })
  if (tm.repeat === 'days') return t('rep.everyD', { n: tm.every ?? 1 })
  return t(`rep.${tm.repeat}`)
}

/** Estado corto: "en 2d 4h", "Vencido", "Hecho · vuelve en 3d", "Fijo". */
function statusOf(tm: Timer, now: number): { text: string; tone: 'hot' | 'done' | '' } {
  const due = nextDue(tm, now)
  if (isDone(tm, now)) return { text: tm.repeat === 'once' || tm.repeat === 'none' || due === undefined ? t('tm.done') : t('tm.doneUntil', { t: countdown(due - now) }), tone: 'done' }
  if (isOverdue(tm, now)) return { text: t('tm.overdue'), tone: 'hot' }
  if (due === undefined) return { text: t('tm.pinned'), tone: '' }
  return { text: t('tm.in', { t: countdown(due - now) }), tone: due - now < 3_600_000 * 6 ? 'hot' : '' }
}

const toggleDone = (setState: SetState, tm: Timer, now: number) =>
  setState(s => ({ ...s, timers: (s.timers ?? []).map(x => (x.id !== tm.id ? x : { ...x, done: isDone(x, now) ? undefined : doneValue(x, now) })) }))

/** Franja de la línea de tiempo: los temporizadores pendientes más cercanos (o vencidos), con su botón de hecho. */
export function TimerStrip({ state, setState, games, now, goMine }: Pick<Ctx, 'state' | 'setState' | 'games' | 'now'> & { goMine: () => void }) {
  const list = sortTimers(state.timers ?? [], now).filter(tm => !isDone(tm, now) && (tm.repeat === 'none' || (nextDue(tm, now) ?? Infinity) - now < 2 * 86_400_000)).slice(0, 8)
  if (!list.length) return null
  return (
    <section className="soon-strip timer-strip" aria-label={t('tm.strip')}>
      <h3>
        <span className="soon-ttl">{t('tm.strip')} <small>{list.length}</small></span>
        <button className="btn sm goto-btn soon-more" onClick={goMine}>{t('tm.manage')}</button>
      </h3>
      <div className="soon-list open">
        {list.map(tm => {
          const g = games.find(x => x.id === tm.group)
          const st = statusOf(tm, now)
          return (
            <div key={tm.id} className={`soon-card timer-card ${st.tone === 'hot' ? 'urgent' : ''}`} style={g ? cssVar(g) : undefined} title={tm.note || tm.title}>
              <button className="tm-check" onClick={() => toggleDone(setState, tm, now)} aria-label={`${t('tm.done')}: ${tm.title}`} title={t('tm.done')}>✓</button>
              <span className="soon-txt"><b>{tm.title}</b><small>{g ? g.short : t('tm.general')} · {repeatLabel(tm)}</small></span>
              <em>{st.text}</em>
            </div>
          )
        })}
      </div>
    </section>
  )
}

interface Draft { id?: string; title: string; group: string; repeat: Repeat; at: string; every: number; note: string; newName: string; newColor: string }

const blank = (now: number, group = ''): Draft => ({ title: '', group, repeat: 'weekly', at: localInput(Math.ceil(now / 3_600_000) * 3_600_000), every: 2, note: '', newName: '', newColor: COLORS[0] })

/** Sección de "Mis gachas": la lista por juego/grupo y el formulario para crear o editar. */
export function TimersPanel({ ctx }: { ctx: Ctx }) {
  const { state, setState, games, now } = ctx
  const [draft, setDraft] = useState<Draft | null>(null)
  const [err, setErr] = useState('')
  const timers = state.timers ?? []
  const custom = state.customGames.filter(isCustomGame)
  const followed = trackedGames(games, state.tracked).filter(g => !isCustomGame(g))
  // Grupos con algo dentro, en este orden: General, tus juegos (el orden que elegiste), tus grupos propios; los grupos propios vacíos también.
  const all: { id: string; game?: Game }[] = [
    { id: '' },
    ...followed.map(g => ({ id: g.id, game: g })),
    ...games.filter(g => !isCustomGame(g) && !state.tracked.includes(g.id) && timers.some(tm => tm.group === g.id)).map(g => ({ id: g.id, game: g })),
    ...custom.map(g => ({ id: g.id, game: g })),
  ]
  const groups = all.filter(gr => timers.some(tm => tm.group === gr.id) || (gr.game && isCustomGame(gr.game)))

  const save = () => {
    if (!draft) return
    const at = draft.repeat === 'none' ? new Date(now).toISOString() : draft.at ? new Date(draft.at).toISOString() : ''
    if (!draft.title.trim() || !at || (draft.group === NEW_GROUP && !draft.newName.trim())) { setErr(t('tm.need')); return }
    setState(s => {
      let group = draft.group
      let customGames = s.customGames
      if (group === NEW_GROUP) {
        const g = makeGroup(draft.newName, draft.newColor)
        customGames = [...customGames, g]
        group = g.id
      }
      const old = (s.timers ?? []).find(x => x.id === draft.id)
      const tm: Timer = {
        id: draft.id ?? newTimerId(), title: draft.title.trim().slice(0, 80), group, repeat: draft.repeat, at,
        every: draft.repeat === 'hours' || draft.repeat === 'days' ? Math.max(1, Math.round(draft.every)) : undefined,
        note: draft.note.trim() ? draft.note.trim().slice(0, 200) : undefined,
        // Si cambias cuándo toca, deja de estar hecho.
        done: old && old.at === at && old.repeat === draft.repeat && old.every === draft.every ? old.done : undefined,
        created: old?.created ?? Date.now(),
      }
      return { ...s, customGames, timers: old ? (s.timers ?? []).map(x => (x.id === tm.id ? tm : x)) : [...(s.timers ?? []), tm] }
    })
    setDraft(null)
    setErr('')
  }
  const edit = (tm: Timer) => {
    setErr('')
    setDraft({ id: tm.id, title: tm.title, group: tm.group, repeat: tm.repeat, at: localInput(+new Date(tm.at)), every: tm.every ?? 2, note: tm.note ?? '', newName: '', newColor: COLORS[0] })
  }
  const remove = (tm: Timer) => {
    if (!window.confirm(t('tm.confirmTimer', { name: tm.title }))) return
    setState(s => ({ ...s, timers: (s.timers ?? []).filter(x => x.id !== tm.id) }))
  }
  const removeGroup = (g: Game) => {
    const n = timers.filter(tm => tm.group === g.id).length
    if (!window.confirm(t('tm.confirmGroup', { name: g.name, n }))) return
    setState(s => ({ ...s, customGames: s.customGames.filter(x => x.id !== g.id), timers: (s.timers ?? []).filter(x => x.group !== g.id) }))
  }

  return (
    <section className="timers">
      <div className="row between tm-top">
        {/* La explicación, plegada en un botón ⓘ junto al título (como "¿Cómo se calcula?" de Tiradas). */}
        <h3>{t('tm.title')}</h3>
        <details className="plan-disclaimer tm-info">
          <summary className="btn sm" aria-label={t('tm.info')} title={t('tm.info')}>ⓘ</summary>
          <p className="muted">{t('tm.lead')}{!state.notify && <> {t('tm.notifyHint')}</>}</p>
        </details>
        <span className="grow" />
        {!draft && <button className="btn sm primary" onClick={() => { setErr(''); setDraft(blank(now)) }}>{t('tm.add')}</button>}
      </div>

      {draft && (
        <form className="tm-form" onSubmit={ev => { ev.preventDefault(); save() }}>
          <label><span>{t('tm.name')}</span>
            <input value={draft.title} maxLength={80} placeholder={t('tm.namePh')} onChange={e => setDraft({ ...draft, title: e.target.value })} autoFocus /></label>
          <label><span>{t('tm.group')}</span>
            <select value={draft.group} onChange={e => setDraft({ ...draft, group: e.target.value })}>
              <option value="">{t('tm.general')}</option>
              {followed.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              {custom.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              {draft.group && !followed.some(g => g.id === draft.group) && !custom.some(g => g.id === draft.group) && draft.group !== NEW_GROUP &&
                <option value={draft.group}>{games.find(g => g.id === draft.group)?.name ?? draft.group}</option>}
              <option value={NEW_GROUP}>{t('tm.newGroup')}</option>
            </select></label>
          {draft.group === NEW_GROUP && (
            <div className="tm-newgroup">
              <label><span>{t('tm.groupName')}</span><input value={draft.newName} maxLength={40} onChange={e => setDraft({ ...draft, newName: e.target.value })} /></label>
              <div className="tm-colors" role="radiogroup" aria-label={t('tm.color')}>
                {COLORS.map(c => <button type="button" key={c} role="radio" aria-checked={draft.newColor === c} aria-label={c} className={`tm-color ${draft.newColor === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setDraft({ ...draft, newColor: c })} />)}
              </div>
            </div>
          )}
          <label><span>{t('tm.repeat')}</span>
            <select value={draft.repeat} onChange={e => setDraft({ ...draft, repeat: e.target.value as Repeat })}>
              {REPEATS.map(r => <option key={r} value={r}>{t(`rep.${r}`)}</option>)}
            </select></label>
          {(draft.repeat === 'hours' || draft.repeat === 'days') && (
            <label><span>{t('tm.every')}</span>
              <span className="tm-every"><input type="number" min={1} max={draft.repeat === 'hours' ? 720 : 365} value={draft.every} onChange={e => setDraft({ ...draft, every: Number(e.target.value) || 1 })} />
                {draft.repeat === 'hours' ? t('unit.h') : t('unit.d')}</span></label>
          )}
          {draft.repeat !== 'none' && (
            <label><span>{t('tm.when')}</span>
              <input type="datetime-local" value={draft.at} onChange={e => setDraft({ ...draft, at: e.target.value })} /></label>
          )}
          <label className="tm-wide"><span>{t('tm.note')}</span>
            <input value={draft.note} maxLength={200} onChange={e => setDraft({ ...draft, note: e.target.value })} /></label>
          {err && <p className="tm-err" role="alert">{err}</p>}
          <div className="group tm-wide">
            <button type="submit" className="btn sm primary">{t('tm.save')}</button>
            <button type="button" className="btn sm ghost" onClick={() => { setDraft(null); setErr('') }}>{t('tm.cancel')}</button>
          </div>
        </form>
      )}

      {!timers.length && !draft && <p className="muted">{t('tm.empty')}</p>}
      <div className="tm-groups">
        {groups.map(gr => {
          const list = sortTimers(timers.filter(tm => tm.group === gr.id), now)
          return (
            <div key={gr.id || 'general'} className="tm-group" style={gr.game ? cssVar(gr.game) : undefined}>
              <h4 className="tm-head">
                {gr.game && !isCustomGame(gr.game) ? <GameAvatar game={gr.game} state={state} size={26} /> : <span className="tm-dot" style={gr.game ? { background: gr.game.color } : undefined} aria-hidden />}
                <span className="grow">{gr.game?.name ?? t('tm.general')}</span>
                {gr.game && isCustomGame(gr.game) && <button className="btn sm ghost" onClick={() => removeGroup(gr.game!)}>{t('tm.deleteGroup')}</button>}
              </h4>
              <ul className="tm-list">
                {list.map(tm => {
                  const st = statusOf(tm, now)
                  const done = isDone(tm, now)
                  const due = nextDue(tm, now)
                  return (
                    <li key={tm.id} className={done ? 'tm-done' : undefined}>
                      <button className={`ichip tm-tick ${done ? 'on' : ''}`} onClick={() => toggleDone(setState, tm, now)} aria-pressed={done} aria-label={done ? t('tm.undo') : t('tm.done')} title={done ? t('tm.undo') : t('tm.done')}>✓</button>
                      <span className="grow tm-txt">
                        <b>{tm.title}</b>
                        <small className="muted">{repeatLabel(tm)}{due !== undefined && <> · {fmtDateTime(new Date(due).toISOString())}</>}{tm.note && <> · {tm.note}</>}</small>
                      </span>
                      <span className={`tag ${st.tone === 'hot' ? 'bad' : st.tone === 'done' ? 'good' : 'mid'}`}>{st.text}</span>
                      <button className="btn sm ghost" onClick={() => edit(tm)}>{t('tm.edit')}</button>
                      <button className="x" onClick={() => remove(tm)} aria-label={`${t('tm.delete')}: ${tm.title}`} title={t('tm.delete')}>×</button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
    </section>
  )
}

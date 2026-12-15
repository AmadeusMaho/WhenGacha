import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { evTitle, featName, isTranslated, t, tx } from './i18n'
import { bannerArt, eventImage, faceOf, splashOf } from './images'
import { KIND_LABEL, autoSkipped, countdown, eventStatus, isSkipped, partialPulls, pullsBefore, verdict } from './logic'
import { GameAvatar, Img, Tag, TrMark, fmtDateTime, fmtEnd, ratioOf, useArtShape, type Ctx } from './ui'
import type { GameEvent } from './types'

/** Juegos cuyas imágenes de banner traen un margen vacío o transparente arriba (Uma: franja vacía; Blue Archive: el personaje sale del marco):
 *  se recortan un poco más por arriba para que no quede un hueco. */
const TRIM_TOP = new Set(['uma', 'bluearchive'])

/** Último punto donde el usuario hizo clic: el modal "crece" desde ahí. */
export const lastPointer = { x: 0, y: 0 }

export default function EventModal({ event: e, onClose, closing, ...ctx }: Ctx & { event: GameEvent; onClose: () => void; closing: boolean }) {
  const { state, setState, now, gameOf } = ctx
  const g = gameOf(e.gameId)
  const st = eventStatus(e, now)
  const done = !!state.done[e.id]
  const box = useRef<HTMLDivElement>(null)
  const [pop, setPop] = useState(false) // chispa ✦ al marcar como completado
  const isBanner = e.kind === 'banner'
  // Omitido en las tiradas (sorteo, invitación o quitado a mano): se ve en la etiqueta y se puede volver a contar abajo.
  const skippable = !isBanner && e.pulls > 0
  const skipped = skippable && isSkipped(e, state.skipped)
  const v = skipped && st !== 'ended' ? { label: t('skip.tag'), tone: 'off' as const } : verdict(e, now, g)
  const art = isBanner ? bannerArt(e) : eventImage(e)
  const plan = pullsBefore(e, state, g, now)
  const f0Splash = isBanner ? splashOf(e.gameId, e.featured[0]) : undefined
  // Forma real del arte del banner (ver `useArtShape`): el arte de personaje va alto y con su fondo desenfocado; los banners compuestos,
  // con su propia proporción sobre fondo oscuro neutro (algunos traen partes transparentes, como el sombrero de Makoto); las tiras muy
  // alargadas, enteras arriba; y las imágenes pequeñas, sin ampliarlas a lo grande.
  const shape = useArtShape(isBanner && !f0Splash ? art : undefined)
  const ratio = ratioOf(art)
  const charArt = isBanner && (!!f0Splash || shape === 'vertical' || shape === 'square' || shape === 'small')
  const wideArt = isBanner && (shape === 'wide' || shape === 'strip')
  // Proporción mínima 2:1 (≈ 320 px de alto en el modal): con un tope de altura en CSS, el navegador encogería el ANCHO para mantener
  // la proporción y quedaría un hueco a la derecha (banners 16:9 de PGR). Así siempre ocupa todo el ancho; lo que sobra arriba/abajo se recorta.
  const backdrop = charArt

  useEffect(() => {
    const onKey = (k: KeyboardEvent) => k.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useLayoutEffect(() => {
    const r = box.current?.getBoundingClientRect()
    if (r && lastPointer.x) box.current!.style.transformOrigin = `${lastPointer.x - r.left}px ${lastPointer.y - r.top}px`
  }, [])

  const when = st === 'upcoming' ? t('card.startsIn', { t: countdown(+new Date(e.start) - now) })
    : st === 'active' ? (e.open ? t('time.open') : t('card.endsIn', { t: countdown(+new Date(e.end) - now) })) : t('time.ended')

  return (
    <div className={`backdrop ${closing ? 'closing' : ''}`} onClick={onClose}>
      <div ref={box} className={`modal ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-label={evTitle(e)}
        style={{ '--c': g?.color } as React.CSSProperties} onClick={ev => ev.stopPropagation()}>
        <button className="close" onClick={onClose} aria-label={t('modal.close')}>×</button>
        <div className={`modal-hero ${charArt ? 'tall' : isBanner && e.gameId === 'uma' && e.image ? 'bnr' : ''} ${backdrop ? 'has-bg' : ''} ${!f0Splash && shape ? `art-${shape}` : ''} ${wideArt ? 'wide-art' : ''} ${wideArt && TRIM_TOP.has(e.gameId) ? 'trim-top' : ''}`}
          style={wideArt && ratio ? { aspectRatio: String(Math.min(3.2, Math.max(2, ratio * (TRIM_TOP.has(e.gameId) ? 1.15 : 1)))) } : undefined}>
          {/* Splash de personaje: detrás, la misma imagen desenfocada (como los retratos de Mis gachas). */}
          {backdrop && <span className="hero-bg" aria-hidden><Img src={art} /></span>}
          <Img className={`hero-art ${e.gameId}`} src={art} />
          <div className="modal-hero-fade" />
          <div className="modal-title">
            {g && <GameAvatar game={g} state={state} size={44} />}
            <div>
              <small>{g?.name} · {KIND_LABEL[e.kind]}</small>
              <h2>{evTitle(e)}</h2>
              {isTranslated(e) && <small className="tr-orig">{t('tr.hint', { orig: e.title })}</small>}
            </div>
          </div>
        </div>
        <div className="modal-body">
          <div className="row wrap">
            {v.label && <Tag tone={v.tone}>{v.label}</Tag>}
            {e.precision && <Tag tone="mid">≈ {t(e.precision === 'estimated' ? 'prec.estimated' : 'prec.approx')}</Tag>}
            <strong>{when}</strong>
            <span className="muted">{fmtDateTime(e.start, true)} → {e.open ? t('time.open') : fmtEnd(e, true)}</span>
          </div>
          {e.pulls > 0 && <p className={`pulls ${skipped ? 'skipped-pulls' : ''}`}>{t('modal.pulls', { n: e.pulls })}{e.hours ? t('modal.pullsHours', { h: e.hours }) : ''}</p>}
          {skipped && <p className="desc muted skip-note">{t(autoSkipped(e, state.skipped) ? 'skip.auto' : 'skip.manual')}</p>}
          {e.description && <p className="desc">{tx(e.description)}</p>}
          {/* "Hora aprox." ya lo dice la etiqueta ≈; solo se explica la fecha estimada (aún sin anunciar). */}
          {e.precision === 'estimated' && <p className="desc muted">{t('prec.estimatedHint')}</p>}
          {plan && (
            <>
              <h3>{t('pull.title')}</h3>
              <p className="pulls"><b>~{plan.total}</b> {t('pull.unit')}</p>
              {plan.items.length > 0 ? (
                <ul className="pull-list">
                  {plan.items.map(p => (
                    <li key={p.id}>
                      <span>{evTitle(p)}</span>
                      <em>~{p.pulls}✦</em>
                      <button className="btn sm ghost" onClick={() => setState(s => ({ ...s, done: { ...s.done, [p.id]: true } }))}>{t('pull.done')}</button>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted">{t('pull.none')}</p>}
              <small className="muted">{t(partialPulls(g) ? 'pull.notePartial' : 'pull.note')}</small>
            </>
          )}
          {e.featured.length > 0 && (
            <>
              <h3>{t('modal.featured')}</h3>
              <div className="featured">
                {e.featured.map(f => (
                  <div key={f.name} className="portrait">
                    <Img src={splashOf(e.gameId, f) ?? faceOf(e.gameId, f)} />
                    <span title={featName(f) !== f.name ? t('tr.hint', { orig: f.name }) : undefined}><TrMark e={{ title: f.name, tr: f.tr }} />{featName(f)}</span>
                    {f.tag && <small>{f.tag}</small>}
                  </div>
                ))}
              </div>
            </>
          )}
          {e.items.length > 0 && (
            <>
              <h3>{t('modal.rewards')}</h3>
              <div className="rewards">
                {e.items.map(r => (
                  <span key={r.name} className="reward"><Img src={r.icon} />{r.name}{r.amount > 0 && <b>×{r.amount.toLocaleString()}</b>}</span>
                ))}
              </div>
            </>
          )}
          <div className="row actions">
            <button className={`btn mark ${done ? '' : 'primary'} ${pop ? 'pop' : ''}`} onClick={() => {
              if (!done) { setPop(true); setTimeout(() => setPop(false), 700) }
              setState(s => ({ ...s, done: { ...s.done, [e.id]: !done } }))
            }}>
              {!done && <span className="spark" aria-hidden>✦</span>}{done ? t('modal.undo') : t('modal.markDone')}
            </button>
            {skippable && (
              <button className="btn ghost skip-btn" aria-pressed={skipped} onClick={() => setState(s => ({ ...s, skipped: { ...s.skipped, [e.id]: !skipped } }))}>
                {skipped ? t('skip.undo') : t('skip.short')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

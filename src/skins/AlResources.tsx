import { useEffect, useState } from 'react'
import type { Lang } from '../i18n'
import type { AppState } from '../types'

/**
 * Skin Azur Lane (10 dic 2026): los CONTADORES DE RECURSOS de la barra superior del puerto (petróleo, monedas y gemas, en la cápsula
 * hexagonal res_bg_1920 del juego), con datos de verdad de la app en lugar de recursos del juego:
 * - Petróleo = eventos y desafíos en curso de tus juegos (lo que gasta tu tiempo).
 * - Monedas  = banners en curso.
 * - Gemas    = códigos de canje disponibles.
 * Lee el estado guardado (`whengacha:v2`, el mismo que escribe store.ts) cada 20 s: no necesita que App se lo pase y no añade nada a las demás
 * skins. Sin juegos seguidos no sale. En móvil se oculta (azurlane.css), como en el juego la barra se compacta.
 */
const T: Record<Lang, { oil: string; gold: string; gem: string }> = {
  es: { oil: 'Eventos y desafíos en curso', gold: 'Banners en curso', gem: 'Códigos de canje disponibles' },
  en: { oil: 'Events and challenges running', gold: 'Banners running', gem: 'Redeem codes available' },
  zh: { oil: '进行中的活动与挑战', gold: '进行中的卡池', gem: '可用兑换码' },
}

interface Counts { oil: number; gold: number; gem: number }

function count(): Counts | null {
  let s: AppState
  try { s = JSON.parse(localStorage.getItem('whengacha:v2') ?? 'null') as AppState } catch { return null }
  if (!s?.tracked?.length) return null
  const mine = new Set(s.tracked), now = Date.now()
  let oil = 0, gold = 0, gem = 0
  for (const e of s.events ?? []) {
    if (!mine.has(e.gameId) || s.done?.[e.id] || e.precision === 'estimated') continue
    if (+new Date(e.start) > now || +new Date(e.end) < now) continue
    if (e.kind === 'banner') gold++; else oil++
  }
  for (const id of s.tracked) gem += s.codes?.[id]?.length ?? 0
  return { oil, gold, gem }
}

export default function AlResources({ lang }: { lang: Lang }) {
  const t = T[lang] ?? T.en
  const [c, setC] = useState<Counts | null>(count)
  useEffect(() => {
    const tick = () => setC(count())
    const id = window.setInterval(tick, 20_000)
    window.addEventListener('storage', tick)
    return () => { window.clearInterval(id); window.removeEventListener('storage', tick) }
  }, [])
  if (!c) return null
  return (
    <div className="al-res" role="group" aria-label="Azur Lane">
      {(['oil', 'gold', 'gem'] as const).map(k => (
        <span key={k} className={`al-res-i al-res-${k}`} title={t[k]} aria-label={`${t[k]}: ${c[k]}`}>
          <i aria-hidden /><b>{c[k]}</b>
        </span>
      ))}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Lang } from '../i18n'

/**
 * Skin Azur Lane (9 dic 2026): la SECRETARIA de la pantalla principal del puerto. Una de las cuatro clásicas (Belfast, Javelin, Laffey,
 * Enterprise; ilustraciones del cliente EN en public/skins/azurlane/sec-*.webp) en el margen libre de la izquierda, con un bocadillo que
 * saluda al llegar y suelta otra frase al tocarla (LINES, en inglés como el juego).
 * - Pantallas anchas (≥ 1600 px): de cuerpo entero en el margen (la web mide 1280 como máximo), así no tapa nada.
 * - Más estrechas: solo un retrato redondo abajo a la izquierda que abre el bocadillo. En móvil no sale (skins.css lo oculta).
 * - "⇄" cambia de secretaria y "–" la recoge (se recuerdan: whengacha:al-sec, whengacha:al-sec-hide).
 */
const SECS = ['belfast', 'javelin', 'laffey', 'enterprise'] as const
type Sec = typeof SECS[number]
const NAMES: Record<Sec, string> = { belfast: 'Belfast', javelin: 'Javelin', laffey: 'Laffey', enterprise: 'Enterprise' }

/**
 * Frases de cada secretaria, SIEMPRE en inglés (el idioma del cliente del juego que usa la web, sea cual sea el idioma de la página).
 * La primera es la de llegada (Login); las demás salen al tocarla, en orden. Líneas originales del juego (traducción inglesa de la wiki
 * azurlane.koumakan.jp, pestaña Quotes de cada barco, ilustración por defecto), que aportó el dueño el 9 dic 2026: Login, Secretary (Idle),
 * Secretary (Touch), Headpat y algunas de misiones. Se dejaron fuera Special Touch, afinidad y juramento (la web es pública).
 */
const LINES: Record<Sec, string[]> = {
  belfast: [
    "Welcome back, master. I've prepared the tea. Furthermore, I've sorted the documents over here. Please work at your leisure.",
    'In order to become an excellent master, you must start from self confidence. Please do your best to turn your will into action, master.',
    "Do you want some tea? Ah... if you want something else, I'll prepare some coffee or whiskey.",
    "Sunbathing on Thames river wasn't bad. But this current life of mine is better...",
    'Aimlessly touching a lady is not a gentlemanly behaviour. Please behave yourself around others.',
    'A new mission has been given to us, master. Please confirm it.',
    'Your rewards have been delivered, Master.',
  ],
  javelin: [
    'Welcome back, Commander!',
    "Let's work hard for the whole day!",
    "Fwa... I don't like to feel nonexistent. I'm gonna strike back~",
    "I'm very lucky!",
    "Commander, Commander, let's play with me~!",
    'Commander... it feels safe by your side~',
    "Ehehe~ I'm pretty awesome, right?",
    "Commander, I'm pumped up!",
    'Commander, Commander, new missions have been issued!',
  ],
  laffey: [
    "Did you have a good rest, Commander? I'm full of energy. Probably.",
    "Commander, don't you think we should plant some flowers?",
    "Since you're ignoring me, I might as well... *yawns*... get some sleep.",
    "Yes? This is what I look like when I'm happy.",
    "I'm not trying to make you pay attention to me. Nope, not at all...",
    "I'm not trying to get you to play with me. Nope, probably not...",
    'Commander... am I... scary?',
    'Are you tired, Commander?',
    'Mmh... Stop shaking me, Commander...',
    "Looks like we've still got a few missions to do...",
  ],
  enterprise: [
    "You've come. If it's fighting, I'm ready for it any time.",
    "Is it you, Commander? ...Recently, I'm thinking about whether or not I can engage in anti-submarine actions...",
    "Luck is also a part of strength? Then if possible, I'd like to impart some of it to my older sister.",
    'So long as we live, there are things that will never go our way. When we die, it must happen in a way that carries no regrets.',
    'What is it? Sortie time?',
    'Commander, your missions are not yet completed. Hurry up and set off!',
    'Commander, the rewards are here.',
  ],
}

/** Textos de los botones (estos sí, en el idioma de la página). */
const T: Record<Lang, { next: string; hide: string; show: string; change: string }> = {
  es: { next: 'Otra frase', hide: 'Recoger a la secretaria', show: 'Llamar a la secretaria', change: 'Cambiar de secretaria' },
  en: { next: 'Another line', hide: 'Dismiss the secretary', show: 'Call the secretary', change: 'Change secretary' },
  zh: { next: '换一句', hide: '收起秘书舰', show: '呼叫秘书舰', change: '更换秘书舰' },
}

const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* solo esta visita */ } }

export default function AlSecretary({ lang }: { lang: Lang }) {
  const t = T[lang] ?? T.en
  const [sec, setSec] = useState<Sec>(() => { const r = read('whengacha:al-sec'); return (SECS as readonly string[]).includes(r ?? '') ? r as Sec : SECS[Math.floor(Math.random() * SECS.length)] })
  const [hidden, setHidden] = useState(() => read('whengacha:al-sec-hide') === '1')
  const lines = LINES[sec]
  const [n, setN] = useState(0)
  // El bocadillo se ve al llegar (saludo) y cada vez que se la toca; se apaga solo.
  const [talk, setTalk] = useState(true)
  // Más tiempo para las frases largas (≈ 70 ms por letra, al menos 6 s).
  useEffect(() => { if (!talk) return; const id = setTimeout(() => setTalk(false), Math.max(6000, lines[n].length * 70)); return () => clearTimeout(id) }, [talk, n, lines])
  const say = () => { setN(v => (v + 1) % lines.length); setTalk(true) }
  const change = () => { const next = SECS[(SECS.indexOf(sec) + 1) % SECS.length]; setSec(next); write('whengacha:al-sec', next); setN(1); setTalk(true) }
  const toggle = () => { const v = !hidden; setHidden(v); write('whengacha:al-sec-hide', v ? '1' : '0'); if (!v) { setN(0); setTalk(true) } }

  // En un portal al <body>, como el reproductor: dentro de la cabecera (sticky, con backdrop-filter) `position: fixed` no se coloca en la ventana.
  return createPortal(
    <aside className={`al-sec al-${sec}${hidden ? ' off' : ''}${talk ? ' talk' : ''}`} aria-label={NAMES[sec]}>
      {!hidden && <img className="al-sec-fig" src={`/skins/azurlane/sec-${sec}.webp`} alt="" onClick={say} draggable={false} />}
      {!hidden && <p className="al-sec-say" role="status" lang="en" key={`${sec}:${n}`}><b>{NAMES[sec]}</b>{lines[n]}</p>}
      <div className="al-sec-bar">
        <button className="al-sec-chip" onClick={hidden ? toggle : say} title={hidden ? t.show : t.next} aria-label={hidden ? t.show : t.next}
          style={{ backgroundImage: `url(/skins/azurlane/sec-${sec}.webp)` }} />
        {!hidden && <button className="al-sec-btn" onClick={change} title={t.change} aria-label={t.change}>⇄</button>}
        {!hidden && <button className="al-sec-btn" onClick={toggle} title={t.hide} aria-label={t.hide}>–</button>}
      </div>
    </aside>,
    document.body,
  )
}

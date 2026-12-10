import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { CATALOG } from '../catalog'
import { useLang, type Lang } from '../i18n'
import LiveWallpaper from './LiveWallpaper'
import { useLiveWithFeed } from './liveFeed'
import { clearNotice, loginWithCode, logout, requestLink, supportConfig, useNotice, type ApiResult } from './premium'
import { EXEDRA_WITCH, SKINS, applySkin, endPreview, preloadSkinCss, setSkin, startPreview, usePreview, useSkin, useSupporter } from './skins'
import SupportDialog from './SupportDialog'
import SkinMusic from './SkinMusic'
import GemSpin from './GemSpin'
import AlSecretary from './AlSecretary'
import AlResources from './AlResources'
import './skins.css'
import { setTiltEnabled, subscribeTilt, tiltEnabled } from './akTilt'
import './nikkeShots'
import { baDark, setBaDark, subscribeBaDark } from './baDark'
import { endExPreview, exMode, previewExMode, previewExModeNow, setExMode, subscribeExMode } from './exMode'
import { liveState, setLiveMode, subscribeLive, type LiveMode } from './liveMode'

/** Magia Exedra, vista previa: la canción de cada modo (canales oficiales, oEmbed 200 el 4 dic 2026) y el segundo en que empieza. Chica mágica:
 *  "Decretum" (Yuki Kajiura Official) desde el segundo 18 (elección del dueño); bruja: "Magia" (Kalafina, el ending oscuro, la más vista). */
const EX_TRY = { girl: ['XeMVu1OYYps', 18], witch: ['epgovgrMnxk', 0] } as const

/** Pestañas sin fondo animado: muestran el fondo propio de la skin (o el de su tabLive). */
const NO_LIVE_TABS = new Set(['mine'])

/** Pantalla táctil o estrecha: ahí el menú de skins tapa la página y la vista previa va en la barra flotante (`dock`). */
const touchLike = () => window.matchMedia('(hover: none), (max-width: 600px)').matches
/** Cuánto dura como mucho la vista previa con la barra flotante: lo bastante para recorrer las pestañas, no para quedársela. */
const DOCK_MS = 3 * 60_000
/** La skin anterior o siguiente del menú, en bucle. */
const stepSkin = (id: string, d: number) => { const i = SKINS.findIndex(k => k.id === id); return SKINS[(i + d + SKINS.length) % SKINS.length].id }

/** Textos propios (no van en locales.ts para que quitar las skins no toque nada más). */
const TXT: Record<Lang, Record<string, string>> = {
  es: { title: 'Skin del sitio', none: 'Original', locked: 'Las skins vienen con WhenGacha Premium. Con un solo apoyo de {min} las desbloqueas todas y son tuyas para siempre 💛',
    support: 'Apoyar y desbloquear', have: 'Escribe el correo que usaste al apoyar y te mando un enlace para activar Premium aquí. Solo llega a correos de quienes apoyaron.',
    email: 'Tu correo', send: 'Enviar enlace', busy: 'Enviando…', sent: 'Si ese correo apoyó el proyecto, te llegará en unos minutos un enlace de un solo uso, válido 30 minutos (mira también en spam). Si no, no se envía nada.',
    active: 'Premium activo en este dispositivo 💛', logout: 'Cerrar sesión aquí', loginOk: '¡Listo! Premium activado en este dispositivo 💛',
    loginBad: 'Ese enlace caducó o ya se usó. Pide otro con tu correo.', invalid: 'Revisa el correo.',
    'too-many': 'Muchos intentos seguidos, espera unos minutos.', unavailable: 'Ahora mismo no se puede, prueba más tarde.',
    try: 'Vista previa', haveLink: '¿Ya apoyaste? Entra con tu correo →', back: '← Volver', loginTitle: 'Entrar a Premium',
    codeHint: '¿El correo se abrió dentro de Gmail u otra app? Escribe tu correo arriba y aquí el código de 6 cifras que viene en él.', code: 'Código', enter: 'Entrar', codeBad: 'Código incorrecto o caducado. Pide otro correo.',
    tilt: 'Efecto giroscopio', tiltHint: 'Las tarjetas y botones se inclinan con el ratón o al girar el móvil',
    dark: 'Modo oscuro', darkHint: 'Paneles azul noche en lugar de blancos',
    exMode: 'Modo', exGirl: 'Chica mágica', exWitch: 'Bruja',
    live: 'Fondos animados', liveAuto: 'Auto', liveOn: 'Siempre', liveOff: 'Estáticos',
    liveHint: 'Auto: se mueven con Wi‑Fi y quedan quietos con datos móviles o conexión lenta (ahorra datos)', liveNow: 'Ahora:', liveMoving: 'en movimiento', liveStill: 'estáticos',
    dock: 'Vista previa', dockList: 'Skins', dockExit: 'Salir de la vista previa', dockPrev: 'Skin anterior', dockNext: 'Skin siguiente', dockUnlock: 'Desbloquear', dockMusic: 'Música' },
  en: { title: 'Site skin', none: 'Original', locked: "Skins come with WhenGacha Premium. A single {min} support unlocks them all, and they're yours forever 💛",
    support: 'Support and unlock', have: "Enter the email you used to support and I will send you a link to turn on Premium here. It only goes to supporters' emails.",
    email: 'Your email', send: 'Send link', busy: 'Sending…', sent: 'If that email supported the project, a one-time link valid for 30 minutes will arrive in a few minutes (check spam too). Otherwise nothing is sent.',
    active: 'Premium is on for this device 💛', logout: 'Sign out here', loginOk: 'Done! Premium is on for this device 💛',
    loginBad: 'That link expired or was already used. Ask for a new one with your email.', invalid: 'Check the email.',
    'too-many': 'Too many tries in a row, wait a few minutes.', unavailable: "Can't do it right now, try again later.",
    try: 'Preview', haveLink: 'Already supported? Sign in with your email →', back: '← Back', loginTitle: 'Sign in to Premium',
    codeHint: 'Did the email open inside Gmail or another app? Enter your email above and the 6-digit code from it here.', code: 'Code', enter: 'Sign in', codeBad: 'Wrong or expired code. Ask for a new email.',
    tilt: 'Gyroscope effect', tiltHint: 'Cards and buttons tilt with the mouse or when you turn your phone',
    dark: 'Dark mode', darkHint: 'Night-blue panels instead of white ones',
    exMode: 'Mode', exGirl: 'Magical girl', exWitch: 'Witch',
    live: 'Animated backgrounds', liveAuto: 'Auto', liveOn: 'Always', liveOff: 'Still',
    liveHint: 'Auto: they move on Wi‑Fi and stay still on mobile data or slow connections (saves data)', liveNow: 'Now:', liveMoving: 'moving', liveStill: 'still',
    dock: 'Preview', dockList: 'Skins', dockExit: 'Exit preview', dockPrev: 'Previous skin', dockNext: 'Next skin', dockUnlock: 'Unlock', dockMusic: 'Music' },
  zh: { title: '网站皮肤', none: '原版', locked: '皮肤包含在 WhenGacha 高级版中。只需支持一次 {min}，即可解锁全部皮肤，永久拥有 💛',
    support: '支持并解锁', have: '输入支持时使用的邮箱，我会发给你在此设备开启高级版的链接。只会发给支持者的邮箱。',
    email: '你的邮箱', send: '发送链接', busy: '发送中…', sent: '如果该邮箱支持过本项目，几分钟内会收到一次性链接，30 分钟内有效（也请查看垃圾邮件）。否则不会发送任何内容。',
    active: '此设备已开启高级版 💛', logout: '在此设备退出', loginOk: '好了！此设备已开启高级版 💛',
    loginBad: '链接已过期或已使用，请用邮箱重新获取。', invalid: '请检查邮箱。',
    'too-many': '试太多次了，等几分钟再来。', unavailable: '现在不行，晚点再试试。',
    try: '预览', haveLink: '已经支持过？用邮箱登录 →', back: '← 返回', loginTitle: '登录高级版',
    codeHint: '邮件在 Gmail 或其他应用内打开了？在上面输入你的邮箱，在这里输入邮件中的 6 位验证码。', code: '验证码', enter: '登录', codeBad: '验证码错误或已过期，请重新获取邮件。',
    tilt: '陀螺仪效果', tiltHint: '卡片和按钮会随鼠标或手机转动而倾斜',
    dark: '深色模式', darkHint: '使用夜蓝色面板代替白色',
    exMode: '模式', exGirl: '魔法少女', exWitch: '魔女',
    live: '动态背景', liveAuto: '自动', liveOn: '始终', liveOff: '静态',
    liveHint: '自动：Wi‑Fi 下播放，移动数据或网速慢时保持静止（节省流量）', liveNow: '当前：', liveMoving: '播放中', liveStill: '静止',
    dock: '预览', dockList: '皮肤', dockExit: '退出预览', dockPrev: '上一个皮肤', dockNext: '下一个皮肤', dockUnlock: '解锁', dockMusic: '音乐' },
}

/**
 * Botón "pincel" de la cabecera: skins de WhenGacha Premium, apoyo y acceso por correo. Es lo único que App.tsx monta de las skins.
 * `tab`: la pestaña que se ve (cada una muestra otro fondo animado de la skin, si tiene).
 * `donateUrl`: donación sin Premium, por si el apoyo con Premium aún no está configurado en el servidor.
 */
export default function SkinPicker({ tab, donateUrl }: { tab?: string; donateUrl?: string }) {
  const lang = useLang()
  const s = TXT[lang] ?? TXT.es
  const skin = useSkin()
  const supporter = useSupporter()
  const notice = useNotice()
  const preview = usePreview()
  // Lo que se ve: la vista previa (sin Premium) o la skin elegida.
  const active = preview ?? skin
  // Fondos de la skin + el de la versión actual del juego (liveFeed.ts), en TODAS las pestañas (15 nov 2026; antes solo Arknights y Blue Archive):
  // cada pestaña muestra el siguiente fondo de la lista (LiveWallpaper se vuelve a montar con la pestaña en la key).
  // Magia Exedra en modo bruja (exMode.ts): sus fondos son las barreras de EXEDRA_WITCH, sin el de la versión actual del juego.
  const ex = useSyncExternalStore(subscribeExMode, exMode)
  const baseDef = SKINS.find(k => k.id === active)
  const def = baseDef?.id === 'exedra' && ex === 'witch' ? { ...baseDef, ...EXEDRA_WITCH } : baseDef
  const feedLive = useLiveWithFeed(def === baseDef ? active : null, def?.live)
  // Pestaña con fondo propio (tabLive; PGR en "Mis gachas": el arte de inicio de sesión del juego): ese, en lugar de la rotación.
  // "Mis gachas" no lleva fondo animado en ninguna skin (15 nov 2026, petición del dueño): se ve el fondo propio de cada una (el de antes:
  // la noche de WuWa, los menús de Genshin, "KEEP OUT" de NIKKE…), salvo que la skin defina el suyo en tabLive.
  const tabBg = tab ? def?.tabLive?.[tab] : undefined
  const live = tabBg ? (Array.isArray(tabBg) ? tabBg : [tabBg]) : tab && NO_LIVE_TABS.has(tab) ? undefined : feedLive
  // Giroscopio de la skin Arknights (akTilt.ts): se puede apagar; el interruptor solo sale con esa skin elegida (Premium).
  const tilt = useSyncExternalStore(subscribeTilt, tiltEnabled)
  // Modo oscuro de la skin Blue Archive (baDark.ts): mismo patrón, solo con esa skin elegida.
  const dark = useSyncExternalStore(subscribeBaDark, baDark)
  // Fondos animados en movimiento o estáticos (liveMode.ts): selector solo si la skin puesta trae fondos.
  const liveMode = useSyncExternalStore(subscribeLive, liveState)
  const [open, setOpen] = useState(false)
  // Al abrir el menú se traen las hojas de todas las skins (skins.ts, SKIN_CSS): así la vista previa al pasar el ratón sale al instante, como
  // cuando venían todas en el CSS principal. Quien no abre el menú no las descarga.
  useEffect(() => { if (open) preloadSkinCss() }, [open])
  // Vista del menú: las skins, o "entrar con el correo" (aparte, para no llenar el menú de texto).
  const [view, setView] = useState<'skins' | 'login'>('skins')
  const [dialog, setDialog] = useState(false)
  // Vista previa en móvil (10 dic 2026, dueño: "en la vista previa en móvil no se puede visualizar bien el skin"): ahí el menú tapa casi toda la
  // pantalla y la vista previa vivía solo con él abierto. Al tocar una skin, el menú se recoge en una barra flotante abajo (`dock`): la página
  // queda libre para recorrerla con la skin puesta, con ◀ ▶ para pasar de skin, la lista, desbloquear y ✕. Sigue siendo temporal (no se guarda
  // y se acaba sola a los DOCK_MS, para que no sirva de skin gratis).
  const [dock, setDock] = useState(false)
  // Música de muestra en la barra: arranca sola y ♪ la quita o la vuelve a poner.
  const [dockMusic, setDockMusic] = useState(false)
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<ApiResult | 'busy' | null>(null)
  // Código de 6 cifras del correo (si el enlace se abrió en el navegador interno de Gmail u otra app).
  const [code, setCode] = useState('')
  const [codeStatus, setCodeStatus] = useState<ApiResult | 'busy' | null>(null)
  const box = useRef<HTMLDivElement>(null)
  // El precio mínimo de Premium (el mismo de la ventana de apoyo, de la configuración de Ko-fi del servidor) para el texto del menú; mientras
  // no llega, o si el servidor no lo da, 2 USD (el que puso el dueño el 4 dic 2026).
  const [minPrice, setMinPrice] = useState('2 USD')
  useEffect(() => {
    if (!open || supporter) return
    void supportConfig().then(c => { if (c) setMinPrice(new Intl.NumberFormat(lang, { style: 'currency', currency: c.currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(c.min)) })
  }, [open, supporter, lang])
  // Música de la vista previa (sin Premium, 15 nov 2026): el reproductor de la skin se abre y suena al dejar el ratón medio segundo en su
  // fila (no al cruzar filas: cada una cargaría un vídeo). Es solo una muestra (16 nov 2026: antes seguía sonando al sacar el ratón del
  // menú y se podía usar sin pagar): se quita en cuanto acaba la vista previa (el ratón sale del menú, pasa por "Original", se cierra el
  // menú) y, como mucho, a los 30 s de sonar cada skin (si no, bastaba con dejar el ratón quieto o, en móvil, el menú abierto).
  const [tryMusic, setTryMusic] = useState<string | null>(null)
  useEffect(() => {
    if (!(open || (dock && dockMusic)) || supporter || !preview) { setTryMusic(null); return }
    const t = setTimeout(() => setTryMusic(preview), 500)
    const stop = setTimeout(() => setTryMusic(null), 30_500)
    return () => { clearTimeout(t); clearTimeout(stop) }
  }, [open, dock, dockMusic, supporter, preview])
  // Magia Exedra en la vista previa (4 dic 2026, dueño): el modo no se elige (la vista previa no debe servir de skin gratis); cambia solo
  // cada 15 s con la transformación, empezando por chica mágica, al ritmo de la música de muestra (que empieza a los 0,5 s y dura 30 s:
  // 15 s de cada modo, cada uno con su canción). Empieza en chica mágica SIN transformación (4 dic 2026, dueño: "empieza como chica mágica").
  // Al acabar la vista previa (el ratón sale del menú, pasa por "Original", se cierra) se para todo: el ciclo, la transformación en curso
  // (endExPreview la corta) y la música, y vuelve el modo guardado, igual que en las demás skins.
  const exCycle = !supporter && preview === 'exedra'
  useEffect(() => {
    if (!exCycle) return
    previewExModeNow('girl')
    let next: 'girl' | 'witch' = 'witch'
    let t: ReturnType<typeof setTimeout>
    const step = (ms: number) => { t = setTimeout(() => { previewExMode(next); next = next === 'witch' ? 'girl' : 'witch'; step(15_000) }, ms) }
    // La música suena de 0,5 s a 30,5 s y la canción cambia cuando cambia el modo, que es 1,5 s DESPUÉS de empezar la transformación
    // (exTransform.ts). Empezándola a los 14 s, el cambio cae a los 15,5 s: 15 s de Decretum y 15 s de Magia (4 dic 2026, dueño: antes
    // empezaba a los 15,5 s y Decretum se quedaba 16,5 s y Magia solo 13,5 s).
    step(14_000)
    return () => { clearTimeout(t); endExPreview() }
  }, [exCycle])
  // Posición del menú en pantalla, medida al abrirlo y fija mientras está abierto: cada skin tiene otra altura de cabecera, y con la
  // vista previa el menú saltaba de sitio al pasar el ratón de una fila a otra (10 nov 2026). En móvil manda el CSS (fijo bajo la cabecera).
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  const toggle = () => setOpen(o => {
    const r = box.current?.getBoundingClientRect()
    setPos(!o && r && window.matchMedia('(min-width: 601px)').matches ? { top: r.bottom + 8, right: document.documentElement.clientWidth - r.right } : null)
    return !o
  })

  useEffect(() => { applySkin(active) }, [active])
  // La vista previa solo vive con el menú abierto: al cerrarlo (o en móvil, al tocar fuera) vuelve la vista de siempre.
  useEffect(() => { if (!open && !dock) { endPreview(); setView('skins') } }, [open, dock])
  // La barra se va si la vista previa acaba por otro lado (activar Premium la convierte en la skin puesta) y, como mucho, a los DOCK_MS.
  useEffect(() => { if (dock && (!preview || supporter)) setDock(false) }, [dock, preview, supporter])
  // La música de muestra arranca sola al abrir la barra (dueño, 10 dic 2026), como en el menú; ♪ la quita o la vuelve a poner.
  useEffect(() => { setDockMusic(dock) }, [dock])
  // Durante la vista previa con la barra la página se mira pero no se usa (dueño, 10 dic 2026: que no se navegue gratis con la skin): `.app`
  // queda `inert` (sin clics, toques ni teclado; el scroll de la página sigue). La barra, el reproductor y la secretaria van en portales al
  // <body>, fuera de `.app`, así que siguen funcionando. Al cerrar la vista previa vuelve todo.
  useEffect(() => {
    if (!dock) return
    const app = document.querySelector<HTMLElement>('.app')
    app?.setAttribute('inert', '')
    return () => app?.removeAttribute('inert')
  }, [dock])
  useEffect(() => { if (!dock) return; const t = setTimeout(() => { setDock(false); endPreview() }, DOCK_MS); return () => clearTimeout(t) }, [dock])
  // Al volver desde el enlace del correo, se abre el menú con el resultado.
  useEffect(() => { if (notice) setOpen(true) }, [notice])

  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) { setOpen(false); clearNotice() } }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); clearNotice() } }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc) }
  }, [open])

  const pick = (id: string | null) => { setSkin(id); setOpen(false) }
  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || status === 'busy') return
    setStatus('busy')
    setStatus(await requestLink(email, lang))
  }
  const codeOk = code.replace(/\D/g, '').length === 6
  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !codeOk || codeStatus === 'busy') return
    setCodeStatus('busy')
    const r = await loginWithCode(email, code)
    if (r === 'ok') { setCode(''); setCodeStatus(null); setView('skins') } else setCodeStatus(r)
  }

  // Música de la skin puesta (no de la vista previa): el botón va a la izquierda del pincel y solo existe con una skin.
  const music = skin && supporter ? SKINS.find(k => k.id === skin) : undefined
  // Solo mientras dure la vista previa de ESA skin (4 dic 2026): al acabar había un render en que el reproductor seguía montado y, en Magia
  // Exedra, recibía el cambio de modo de vuelta (y con él la orden de poner Decretum).
  const tryDef = !music && tryMusic && preview === tryMusic ? SKINS.find(k => k.id === tryMusic) : undefined
  // El interruptor de modo de Magia Exedra (va arriba o debajo de la cuadrícula, ver más abajo).
  const exSwitch = (
    <li className="skin-opt live-opt ex-opt" role="none">
      <span>{s.exMode}</span>
      <div className={`ex-switch ${ex}${exCycle ? ' auto' : ''}`} role="radiogroup" aria-label={s.exMode} aria-disabled={exCycle || undefined}>
        <i className="ex-sw-lens" aria-hidden />
        <i className="ex-sw-rift" aria-hidden />
        {(['girl', 'witch'] as const).map(m => (
          <button key={m} role="radio" aria-checked={ex === m} disabled={exCycle} className={`ex-sw-${m}${ex === m ? ' on' : ''}`}
            onPointerDown={e => e.preventDefault()} onClick={() => setExMode(m)}>
            {/* La misma gema del reproductor (GemSpin): la elegida gira; la Soul Gem se llena de negro en modo bruja y se limpia al volver. */}
            <i className="ex-sw-ico" aria-hidden>{m === 'girl'
              ? <GemSpin kind="soul" w={22} h={42} spin={ex === 'girl' ? .12 : 0} corrupt={ex === 'witch' ? 1 : 0} />
              : <GemSpin kind="seed" w={18} h={42} spin={ex === 'witch' ? .2 : 0} />}</i>
            <span><b>{m === 'girl' ? s.exGirl : s.exWitch}</b><small>{m === 'girl' ? 'Soul Gem' : 'Grief Seed'}</small></span>
          </button>
        ))}
      </div>
    </li>
  )
  return (
    <>
    {/* `key`: al cambiar de skin el reproductor se reinicia cerrado (otra lista; no debe empezar a sonar sola). */}
    {music && <SkinMusic key={music.id} skin={music.id} name={music.short ?? music.name} lang={lang} />}
    {/* Magia Exedra: otra canción en cada modo de la vista previa (Decretum / Magia; `EX_TRY`): el mismo reproductor cambia de canción al
        cambiar el modo (SkinMusic, `first`), sin recargarse. */}
    {tryDef && <SkinMusic key={`try:${tryDef.id}`} skin={tryDef.id} name={tryDef.short ?? tryDef.name} lang={lang} preview
      first={tryDef.id === 'exedra' ? EX_TRY[ex][0] : undefined} start={tryDef.id === 'exedra' ? EX_TRY[ex][1] || undefined : undefined} />}
    {/* Azur Lane: la secretaria del puerto en el margen izquierdo (AlSecretary.tsx), con la skin puesta o en vista previa. */}
    {active === 'azurlane' && <AlSecretary lang={lang} />}
    {/* Azur Lane: los contadores de recursos de la barra del puerto (AlResources.tsx), con eventos, banners y códigos reales. */}
    {active === 'azurlane' && <AlResources lang={lang} />}
    <div className="skin" ref={box}>
      {/* Dorado como la insignia Premium (15 nov 2026): que el botón de las skins se vea entre los de la cabecera en todas las skins. */}
      <button className="btn sm lang-btn skin-btn" onClick={toggle} aria-haspopup="menu" aria-expanded={open} title={s.title} aria-label={s.title}>
        {/* Paleta de acuarela (12 nov 2026): contorno con el hueco del pulgar y cuatro pastillas de color con el centro aguado; en el color del botón. */}
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3.2c-5.1 0-9 3.6-9 8.3 0 4.4 3.6 8.3 8.2 8.3 1.4 0 2.1-.8 2.1-1.8 0-.6-.3-1-.6-1.4-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.9-1.8h2.3c2.9 0 4.6-1.9 4.6-4.4 0-3.3-4-5.9-9-5.9z" />
          {[[7.6, 11.2], [9.4, 7.3], [14, 6.6], [17.1, 9.6]].map(([cx, cy]) => (
            <g key={cx}><circle cx={cx} cy={cy} r="1.75" fill="currentColor" fillOpacity=".35" /><circle cx={cx} cy={cy} r=".6" fill="currentColor" stroke="none" /></g>
          ))}
        </svg>
      </button>
      {open && (
        // La vista previa termina al salir del MENÚ, no de cada fila: si una skin cambia el tamaño de las filas, la fila se movía bajo el ratón,
        // la vista previa se quitaba, la fila volvía a su sitio y empezaba otra vez (parpadeo con ZZZ, 10 nov 2026). Ver también onMouseMove en las filas.
        <ul className="skin-panel" role="menu" aria-label={s.title} style={pos ? { position: 'fixed', top: pos.top, right: pos.right } : undefined} onMouseLeave={() => { if (!supporter) endPreview() }}>
          <li className="skin-title">{view === 'login' ? s.loginTitle : s.title}</li>
          {notice && <li className={`skin-msg ${notice === 'login-ok' ? 'good' : 'bad'}`} role="status">{notice === 'login-ok' ? s.loginOk : s.loginBad}</li>}
          {view === 'login' ? (
            <li className="skin-unlock skin-login">
              <button className="linkbtn skin-back" onClick={() => setView('skins')}>{s.back}</button>
              <p>{s.have}</p>
              <form onSubmit={sendLink}>
                <input type="email" value={email} onChange={e => { setEmail(e.target.value); if (status !== 'busy') setStatus(null) }} placeholder={s.email}
                  aria-label={s.email} autoComplete="email" maxLength={254} autoFocus />
                <button className="btn sm" disabled={!email.trim() || status === 'busy'}>{status === 'busy' ? s.busy : s.send}</button>
              </form>
              {status === 'ok' && <small className="skin-msg good" role="status">{s.sent}</small>}
              {status && status !== 'busy' && status !== 'ok' && <small className="skin-msg bad" role="alert">{s[status] ?? s.unavailable}</small>}
              <p className="skin-code-hint">{s.codeHint}</p>
              <form onSubmit={sendCode}>
                <input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} value={code}
                  onChange={e => { setCode(e.target.value.replace(/[^\d ]/g, '')); if (codeStatus !== 'busy') setCodeStatus(null) }}
                  placeholder={s.code} aria-label={s.code} className="skin-code" />
                <button className="btn sm" disabled={!email.trim() || !codeOk || codeStatus === 'busy'}>{codeStatus === 'busy' ? s.busy : s.enter}</button>
              </form>
              {codeStatus && codeStatus !== 'busy' && <small className="skin-msg bad" role="alert">{codeStatus === 'invalid' ? s.codeBad : s[codeStatus] ?? s.unavailable}</small>}
            </li>
          ) : <>
          {/* Opciones de la skin puesta, ARRIBA (antes iban al final de la lista y quedaban lejos). */}
          {/* Solo con la skin puesta de verdad (no en la vista previa: al tocar la casilla la vista previa se cerraba y la casilla desaparecía). */}
          {skin === 'arknights' && (
            <li className="skin-opt" role="none">
              <label title={s.tiltHint}>
                <input type="checkbox" checked={tilt} onChange={e => setTiltEnabled(e.target.checked)} />
                <span>{s.tilt}<small>{s.tiltHint}</small></span>
              </label>
            </li>
          )}
          {skin && SKINS.find(k => k.id === skin)?.live && (
            <li className="skin-opt live-opt" role="none">
              <span>{s.live}<small>{s.liveHint}</small></span>
              <div className="live-seg" role="radiogroup" aria-label={s.live}>
                {(['auto', 'on', 'off'] as LiveMode[]).map(m => (
                  <button key={m} role="radio" aria-checked={liveMode.mode === m} className={liveMode.mode === m ? 'on' : ''} onClick={() => setLiveMode(m)}>
                    {m === 'auto' ? s.liveAuto : m === 'on' ? s.liveOn : s.liveOff}
                  </button>
                ))}
              </div>
              {liveMode.mode === 'auto' && <small className="live-now">{s.liveNow} {liveMode.animated ? s.liveMoving : s.liveStill}</small>}
            </li>
          )}
          {/* Magia Exedra: el interruptor Soul Gem / Grief Seed (4 dic 2026). Con la skin puesta, arriba con las demás opciones; en la vista
              previa (sin poder tocarlo: el modo cambia solo, ver `exCycle`), DEBAJO de la cuadrícula: arriba empujaría las fichas bajo el ratón al
              pasar por Exedra y la vista previa saltaría a otra skin. Diseño en skins.css, "Interruptor de Magia Exedra". */}
          {active === 'exedra' && skin === 'exedra' && exSwitch}
          {skin === 'bluearchive' && (
            <li className="skin-opt" role="none">
              <label title={s.darkHint}>
                <input type="checkbox" checked={dark} onChange={e => setBaDark(e.target.checked)} />
                <span>{s.dark}<small>{s.darkHint}</small></span>
              </label>
            </li>
          )}
          {/* Las skins en una cuadrícula de 3 columnas (4 dic 2026, dueño: "la lista se hizo bastante larga"): icono del juego y nombre en
              cada ficha; la elegida con ✓ y, sin Premium, un candado. Misma lógica que la lista de antes (vista previa al pasar el ratón). */}
          <li role="none" className="skin-grid">
            <div role="group" aria-label={s.title}>
              <button role="menuitemradio" aria-checked={!skin} className={!skin ? 'on' : ''} onClick={() => pick(null)} onMouseMove={() => { if (!supporter) { if (preview) endPreview(); setTryMusic(null) } }}>
                <img src="/logo.webp" alt="" width="30" height="30" /><span>{s.none}</span>{!skin && <i className="skin-tick">✓</i>}
              </button>
              {SKINS.map(k => (
                <button key={k.id} role="menuitemradio" aria-checked={skin === k.id} aria-disabled={!supporter} className={`${skin === k.id ? 'on' : ''} ${supporter ? '' : 'locked'}`} title={k.name}
                  // Sin Premium: vista previa al pasar el ratón (o el foco del teclado) por la ficha; en móvil, al tocarla. Se quita al salir del menú.
                  // onMouseMove y no onMouseEnter: si la skin desplaza las fichas, una "entra" bajo el ratón sin que se mueva, y eso no debe
                  // cambiar la vista previa (provocaba un vaivén entre dos filas).
                  onMouseMove={() => { if (!supporter && preview !== k.id) startPreview(k.id) }}
                  onFocus={() => { if (!supporter) startPreview(k.id) }} onBlur={() => { if (!supporter) endPreview() }}
                  onClick={() => { if (supporter) pick(k.id); else if (touchLike()) { setDock(true); setOpen(false); startPreview(k.id) } else startPreview(k.id) }}>
                  <img src={CATALOG.find(g => g.id === k.game)?.logo} alt="" width="30" height="30" referrerPolicy="no-referrer" /><span>{k.name}</span>
                  {skin === k.id ? <i className="skin-tick">✓</i> : !supporter && <i className="skin-lock" aria-hidden>🔒</i>}
                </button>
              ))}
            </div>
          </li>
          {active === 'exedra' && skin !== 'exedra' && exSwitch}
          {supporter ? (
            <li className="skin-unlock skin-account">
              <p>{s.active}</p>
              <button className="linkbtn" onClick={() => { logout(); setStatus(null) }}>{s.logout}</button>
            </li>
          ) : (
            <li className="skin-unlock">
              <p>{s.locked.replace('{min}', minPrice)}</p>
              <button className="btn sm primary support-open" onClick={() => { setDialog(true); setOpen(false) }}>{s.support}</button>
              <button className="linkbtn skin-have" onClick={() => setView('login')}>{s.haveLink}</button>
            </li>
          )}
          </>}
        </ul>
      )}
      {dock && preview && !supporter && createPortal(
        <div className="skin-dock" role="region" aria-label={`${s.dock} · ${SKINS.find(k => k.id === preview)?.name ?? ''}`}>
          <button className="skin-dock-arrow" aria-label={s.dockPrev} onClick={() => startPreview(stepSkin(preview, -1))}>‹</button>
          <button className="skin-dock-name" onClick={() => { setDock(false); setOpen(true) }} title={s.dockList}>
            <img src={CATALOG.find(g => g.id === SKINS.find(k => k.id === preview)?.game)?.logo} alt="" width="26" height="26" referrerPolicy="no-referrer" />
            <span><small>{s.dock}</small><b>{(d => d?.short ?? d?.name)(SKINS.find(k => k.id === preview))}</b></span>
          </button>
          <button className="skin-dock-arrow" aria-label={s.dockNext} onClick={() => startPreview(stepSkin(preview, 1))}>›</button>
          <button className={`skin-dock-x skin-dock-music${dockMusic ? ' on' : ''}`} aria-pressed={dockMusic} aria-label={s.dockMusic} title={s.dockMusic} onClick={() => setDockMusic(m => !m)}>♪</button>
          <button className="btn sm primary skin-dock-unlock" onClick={() => { setDock(false); endPreview(); setDialog(true) }} >{s.dockUnlock}</button>
          <button className="skin-dock-x" aria-label={s.dockExit} title={s.dockExit} onClick={() => { setDock(false); endPreview() }}>✕</button>
        </div>, document.body)}
      {dialog && <SupportDialog donateUrl={donateUrl} onClose={() => setDialog(false)}
        onLogin={() => { setDialog(false); toggle(); setView('login') }} />}
      {live && active && <LiveWallpaper key={`${active}:${tab}${def !== baseDef ? ":witch" : ""}`} skin={active} live={live} />}
    </div>
    </>
  )
}

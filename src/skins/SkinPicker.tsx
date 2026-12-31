import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { CATALOG } from '../catalog'
import { useLang, type Lang } from '../i18n'
import LiveWallpaper from './LiveWallpaper'
import { useLiveWithFeed } from './liveFeed'
import { clearNotice, loginWithCode, logout, requestLink, useNotice, useSupporter, type ApiResult } from './premium'
import { EXEDRA_WITCH, SKINS, applySkin, preloadSkinCss, setSkin, useSkin } from './skins'
import SkinNews from './SkinNews'
import SkinMusic from './SkinMusic'
import GemSpin from './GemSpin'
import AlSecretary from './AlSecretary'
import AlResources from './AlResources'
import './skins.css'
import { setTiltEnabled, subscribeTilt, tiltEnabled } from './akTilt'
import './nikkeShots'
import { baDark, setBaDark, subscribeBaDark } from './baDark'
import { exMode, setExMode, subscribeExMode } from './exMode'
import { liveState, setLiveMode, subscribeLive, type LiveMode } from './liveMode'

/** Pestañas sin fondo animado: muestran el fondo propio de la skin (o el de su tabLive). */
const NO_LIVE_TABS = new Set(['mine'])

/** Textos propios (no van en locales.ts para que quitar las skins no toque nada más). */
const TXT: Record<Lang, Record<string, string>> = {
  es: { title: 'Skin del sitio', none: 'Original', donateLead: 'Todas las skins son gratis. Si te gustan, puedes apoyar el proyecto 💛', donate: 'Donar', have: 'Escribe el correo con el que donaste y te mando un enlace para poner tu insignia Founder aquí.',
    email: 'Tu correo', send: 'Enviar enlace', busy: 'Enviando…', sent: 'Si ese correo es de un Founder, te llegará en unos minutos un enlace de un solo uso, válido 30 minutos (mira también en spam). Si no, no se envía nada.',
    active: 'Founder: gracias por apoyar desde el principio 💛', logout: 'Cerrar sesión aquí', loginOk: '¡Listo! Tu insignia Founder ya está en este dispositivo 💛',
    loginBad: 'Ese enlace caducó o ya se usó. Pide otro con tu correo.', invalid: 'Revisa el correo.',
    'too-many': 'Muchos intentos seguidos, espera unos minutos.', unavailable: 'Ahora mismo no se puede, prueba más tarde.', haveLink: '¿Eres Founder? Entra con tu correo →', back: '← Volver', loginTitle: 'Entrar como Founder',
    codeHint: '¿El correo se abrió dentro de Gmail u otra app? Escribe tu correo arriba y aquí el código de 6 cifras que viene en él.', code: 'Código', enter: 'Entrar', codeBad: 'Código incorrecto o caducado. Pide otro correo.',
    tilt: 'Efecto giroscopio', tiltHint: 'Las tarjetas y botones se inclinan con el ratón o al girar el móvil',
    dark: 'Modo oscuro', darkHint: 'Paneles azul noche en lugar de blancos',
    exMode: 'Modo', exGirl: 'Chica mágica', exWitch: 'Bruja',
    live: 'Fondos animados', liveAuto: 'Auto', liveOn: 'Siempre', liveOff: 'Estáticos',
    liveHint: 'Auto: se mueven con Wi‑Fi y quedan quietos con datos móviles o conexión lenta (ahorra datos)', liveNow: 'Ahora:', liveMoving: 'en movimiento', liveStill: 'estáticos' },
  en: { title: 'Site skin', none: 'Original', donateLead: 'Every skin is free. If you like them, you can support the project 💛', donate: 'Donate', have: 'Enter the email you donated with and I will send you a link to show your Founder badge here.',
    email: 'Your email', send: 'Send link', busy: 'Sending…', sent: 'If that email belongs to a Founder, a one-time link valid for 30 minutes will arrive in a few minutes (check spam too). Otherwise nothing is sent.',
    active: 'Founder: thanks for your support from the start 💛', logout: 'Sign out here', loginOk: 'Done! Your Founder badge is on this device 💛',
    loginBad: 'That link expired or was already used. Ask for a new one with your email.', invalid: 'Check the email.',
    'too-many': 'Too many tries in a row, wait a few minutes.', unavailable: "Can't do it right now, try again later.", haveLink: 'Are you a Founder? Sign in with your email →', back: '← Back', loginTitle: 'Founder sign-in',
    codeHint: 'Did the email open inside Gmail or another app? Enter your email above and the 6-digit code from it here.', code: 'Code', enter: 'Sign in', codeBad: 'Wrong or expired code. Ask for a new email.',
    tilt: 'Gyroscope effect', tiltHint: 'Cards and buttons tilt with the mouse or when you turn your phone',
    dark: 'Dark mode', darkHint: 'Night-blue panels instead of white ones',
    exMode: 'Mode', exGirl: 'Magical girl', exWitch: 'Witch',
    live: 'Animated backgrounds', liveAuto: 'Auto', liveOn: 'Always', liveOff: 'Still',
    liveHint: 'Auto: they move on Wi‑Fi and stay still on mobile data or slow connections (saves data)', liveNow: 'Now:', liveMoving: 'moving', liveStill: 'still' },
  zh: { title: '网站皮肤', none: '原版', donateLead: '所有皮肤均免费。喜欢的话，可以支持本项目 💛', donate: '捐赠', have: '输入你捐赠时使用的邮箱，我会发送链接，在此设备显示你的 Founder 徽章。',
    email: '你的邮箱', send: '发送链接', busy: '发送中…', sent: '如果该邮箱属于 Founder，几分钟内会收到一次性链接，30 分钟内有效（也请查看垃圾邮件）。否则不会发送任何内容。',
    active: 'Founder：感谢你从一开始的支持 💛', logout: '在此设备退出', loginOk: '好了！此设备已显示你的 Founder 徽章 💛',
    loginBad: '链接已过期或已使用，请用邮箱重新获取。', invalid: '请检查邮箱。',
    'too-many': '试太多次了，等几分钟再来。', unavailable: '现在不行，晚点再试试。', haveLink: '你是 Founder？用邮箱登录 →', back: '← 返回', loginTitle: 'Founder 登录',
    codeHint: '邮件在 Gmail 或其他应用内打开了？在上面输入你的邮箱，在这里输入邮件中的 6 位验证码。', code: '验证码', enter: '登录', codeBad: '验证码错误或已过期，请重新获取邮件。',
    tilt: '陀螺仪效果', tiltHint: '卡片和按钮会随鼠标或手机转动而倾斜',
    dark: '深色模式', darkHint: '使用夜蓝色面板代替白色',
    exMode: '模式', exGirl: '魔法少女', exWitch: '魔女',
    live: '动态背景', liveAuto: '自动', liveOn: '始终', liveOff: '静态',
    liveHint: '自动：Wi‑Fi 下播放，移动数据或网速慢时保持静止（节省流量）', liveNow: '当前：', liveMoving: '播放中', liveStill: '静止' },
}

/**
 * Botón "pincel" de la cabecera: skins (gratis para todos desde el 31 dic 2026), donación y acceso de los Founders con su correo. Es lo único
 * que App.tsx monta de las skins.
 * `tab`: la pestaña que se ve (cada una muestra otro fondo animado de la skin, si tiene). `donateUrl`: la página para donar.
 */
export default function SkinPicker({ tab, donateUrl }: { tab?: string; donateUrl?: string }) {
  const lang = useLang()
  const s = TXT[lang] ?? TXT.es
  const skin = useSkin()
  const supporter = useSupporter()
  const notice = useNotice()
  // Fondos de la skin + el de la versión actual del juego (liveFeed.ts), en TODAS las pestañas (15 nov 2026; antes solo Arknights y Blue Archive):
  // cada pestaña muestra el siguiente fondo de la lista (LiveWallpaper se vuelve a montar con la pestaña en la key).
  // Magia Exedra en modo bruja (exMode.ts): sus fondos son las barreras de EXEDRA_WITCH, sin el de la versión actual del juego.
  const ex = useSyncExternalStore(subscribeExMode, exMode)
  const baseDef = SKINS.find(k => k.id === skin)
  const def = baseDef?.id === 'exedra' && ex === 'witch' ? { ...baseDef, ...EXEDRA_WITCH } : baseDef
  const feedLive = useLiveWithFeed(def === baseDef ? skin : null, def?.live)
  // Pestaña con fondo propio (tabLive; PGR en "Mis gachas": el arte de inicio de sesión del juego): ese, en lugar de la rotación.
  // "Mis gachas" no lleva fondo animado en ninguna skin (15 nov 2026, petición del dueño): se ve el fondo propio de cada una (el de antes:
  // la noche de WuWa, los menús de Genshin, "KEEP OUT" de NIKKE…), salvo que la skin defina el suyo en tabLive.
  const tabBg = tab ? def?.tabLive?.[tab] : undefined
  const live = tabBg ? (Array.isArray(tabBg) ? tabBg : [tabBg]) : tab && NO_LIVE_TABS.has(tab) ? undefined : feedLive
  // Giroscopio de la skin Arknights (akTilt.ts): se puede apagar; el interruptor solo sale con esa skin elegida.
  const tilt = useSyncExternalStore(subscribeTilt, tiltEnabled)
  // Modo oscuro de la skin Blue Archive (baDark.ts): mismo patrón, solo con esa skin elegida.
  const dark = useSyncExternalStore(subscribeBaDark, baDark)
  // Fondos animados en movimiento o estáticos (liveMode.ts): selector solo si la skin puesta trae fondos.
  const liveMode = useSyncExternalStore(subscribeLive, liveState)
  const [open, setOpen] = useState(false)
  // Al abrir el menú se traen las hojas de todas las skins (skins.ts, SKIN_CSS): así cambiar de skin es instantáneo, como
  // cuando venían todas en el CSS principal. Quien no abre el menú no las descarga.
  useEffect(() => { if (open) preloadSkinCss() }, [open])
  // Vista del menú: las skins, o "entrar con el correo" (aparte, para no llenar el menú de texto).
  const [view, setView] = useState<'skins' | 'login'>('skins')
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<ApiResult | 'busy' | null>(null)
  // Código de 6 cifras del correo (si el enlace se abrió en el navegador interno de Gmail u otra app).
  const [code, setCode] = useState('')
  const [codeStatus, setCodeStatus] = useState<ApiResult | 'busy' | null>(null)
  const box = useRef<HTMLDivElement>(null)
  // Posición del menú en pantalla, medida al abrirlo y fija mientras está abierto: cada skin tiene otra altura de cabecera y el
  // menú saltaba de sitio al cambiar de skin (10 nov 2026). En móvil manda el CSS (fijo bajo la cabecera).
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  const toggle = () => setOpen(o => {
    const r = box.current?.getBoundingClientRect()
    setPos(!o && r && window.matchMedia('(min-width: 601px)').matches ? { top: r.bottom + 8, right: document.documentElement.clientWidth - r.right } : null)
    return !o
  })

  useEffect(() => { applySkin(skin) }, [skin])
  useEffect(() => { if (!open) setView('skins') }, [open])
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

  // Música de la skin puesta: el botón va a la izquierda del pincel y solo existe con una skin.
  const music = SKINS.find(k => k.id === skin)
  // El interruptor de modo de Magia Exedra (va arriba o debajo de la cuadrícula, ver más abajo).
  const exSwitch = (
    <li className="skin-opt live-opt ex-opt" role="none">
      <span>{s.exMode}</span>
      <div className={`ex-switch ${ex}`} role="radiogroup" aria-label={s.exMode}>
        <i className="ex-sw-lens" aria-hidden />
        <i className="ex-sw-rift" aria-hidden />
        {(['girl', 'witch'] as const).map(m => (
          <button key={m} role="radio" aria-checked={ex === m} className={`ex-sw-${m}${ex === m ? ' on' : ''}`}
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
    {/* Azur Lane: la secretaria del puerto en el margen izquierdo (AlSecretary.tsx). */}
    {skin === 'azurlane' && <AlSecretary lang={lang} />}
    {/* Azur Lane: los contadores de recursos de la barra del puerto (AlResources.tsx), con eventos, banners y códigos reales. */}
    {skin === 'azurlane' && <AlResources lang={lang} />}
    <div className="skin" ref={box}>
      {/* Dorado (15 nov 2026): que el botón de las skins se vea entre los de la cabecera en todas las skins. */}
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
        <ul className="skin-panel" role="menu" aria-label={s.title} style={pos ? { position: 'fixed', top: pos.top, right: pos.right } : undefined}>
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
          {/* Magia Exedra: el interruptor Soul Gem / Grief Seed (4 dic 2026). Diseño en skins.css, "Interruptor de Magia Exedra". */}
          {skin === 'exedra' && exSwitch}
          {skin === 'bluearchive' && (
            <li className="skin-opt" role="none">
              <label title={s.darkHint}>
                <input type="checkbox" checked={dark} onChange={e => setBaDark(e.target.checked)} />
                <span>{s.dark}<small>{s.darkHint}</small></span>
              </label>
            </li>
          )}
          {/* Las skins en una cuadrícula de 3 columnas (4 dic 2026, dueño: "la lista se hizo bastante larga"): icono del juego y nombre en
              cada ficha; la elegida con ✓. */}
          <li role="none" className="skin-grid">
            <div role="group" aria-label={s.title}>
              <button role="menuitemradio" aria-checked={!skin} className={!skin ? 'on' : ''} onClick={() => pick(null)}>
                <img src="/logo.webp" alt="" width="30" height="30" /><span>{s.none}</span>{!skin && <i className="skin-tick">✓</i>}
              </button>
              {SKINS.map(k => (
                <button key={k.id} role="menuitemradio" aria-checked={skin === k.id} className={skin === k.id ? 'on' : ''} title={k.name} onClick={() => pick(k.id)}>
                  <img src={CATALOG.find(g => g.id === k.game)?.logo} alt="" width="30" height="30" referrerPolicy="no-referrer" /><span>{k.name}</span>
                  {skin === k.id && <i className="skin-tick">✓</i>}
                </button>
              ))}
            </div>
          </li>
          <li className="skin-unlock">
            <p>{s.donateLead}</p>
            {donateUrl && <a className="btn sm primary support-open" href={donateUrl} target="_blank" rel="noopener noreferrer">{s.donate}</a>}
            {supporter
              ? <p className="skin-founder">{s.active} <button className="linkbtn" onClick={() => { logout(); setStatus(null) }}>{s.logout}</button></p>
              : <button className="linkbtn skin-have" onClick={() => setView('login')}>{s.haveLink}</button>}
          </li>
          </>}
        </ul>
      )}
      <SkinNews lang={lang} donateUrl={donateUrl} onSkins={() => { if (!open) toggle() }} />
      {live && skin && <LiveWallpaper key={`${skin}:${tab}${def !== baseDef ? ":witch" : ""}`} skin={skin} live={live} />}
    </div>
    </>
  )
}

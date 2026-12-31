import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useConsentPrompt } from '../ads'
import type { Lang } from '../i18n'

const KEY = 'whengacha:skins-free'
const TXT: Record<Lang, Record<'text' | 'why' | 'about' | 'founder' | 'skins' | 'donate' | 'close', string>> = {
  es: { text: 'Ahora todas las skins son gratis. Si quieres donar, sigue disponible. ¡Muchas gracias por el apoyo! 💛', why: '¿Por qué?',
    about: 'WhenGacha es un proyecto sin ánimo de lucro. Las skins siempre fueron un incentivo para quienes querían apoyar el proyecto, más que algo para vender. Al estar limitadas solo a donaciones, no mucha gente las podía usar, y prefiero que las disfrute todo el mundo.',
    founder: 'Quienes ya habían donado ahora son Founder y tienen su insignia. Donar es opcional y ayuda a pagar el dominio y el servidor.',
    skins: 'Ver skins', donate: 'Donar', close: 'Cerrar' },
  en: { text: 'All skins are now free. Donations are still open if you want to help. Thank you so much for the support! 💛', why: 'Why?',
    about: 'WhenGacha is a non-profit project. Skins were always a thank-you for people who wanted to support it, more than something to sell. With skins limited to donations, not many people could use them, and I would rather have everyone enjoy them.',
    founder: 'People who had already donated are now Founders and have their badge. Donating is optional and helps pay for the domain and the server.',
    skins: 'See skins', donate: 'Donate', close: 'Close' },
  zh: { text: '现在所有皮肤都免费了。如果想支持，仍然可以捐赠。非常感谢大家的支持！💛', why: '为什么？',
    about: 'WhenGacha 是一个非营利项目。皮肤一直是给支持者的一点心意，而不是用来卖的商品。由于只有捐赠者才能使用，能用上的人不多，我更希望每个人都能用上。',
    founder: '之前捐赠过的朋友现在是 Founder，并拥有专属徽章。捐赠完全自愿，会用来支付域名和服务器的费用。',
    skins: '查看皮肤', donate: '捐赠', close: '关闭' },
}

/**
 * Aviso pequeño, una sola vez por navegador: las skins ya son gratis (31 dic 2026). Se apunta como visto en cuanto sale, así que no vuelve
 * aunque no se cierre. "¿Por qué?" despliega la explicación del dueño. Espera a que no esté el aviso de consentimiento, que ocupa el mismo sitio.
 */
export default function SkinNews({ lang, donateUrl, onSkins }: { lang: Lang; donateUrl?: string; onSkins: () => void }) {
  const consent = useConsentPrompt()
  const [show, setShow] = useState(() => { try { return !localStorage.getItem(KEY) } catch { return false } })
  const [more, setMore] = useState(false)
  const visible = show && !consent
  useEffect(() => { if (visible) try { localStorage.setItem(KEY, '1') } catch { /* sin localStorage no se enseña */ } }, [visible])
  if (!visible) return null
  const s = TXT[lang] ?? TXT.es
  const close = () => setShow(false)
  return createPortal(
    <div className="consent skin-news" role="status">
      <p>{s.text} <button className="linkbtn skin-news-why" aria-expanded={more} onClick={() => setMore(m => !m)}>{s.why}</button></p>
      {more && <div className="skin-news-more"><p>{s.about}</p><p>{s.founder}</p></div>}
      <div className="consent-actions">
        <button className="btn sm primary" onClick={() => { close(); onSkins() }}>{s.skins}</button>
        {donateUrl && <a className="btn sm" href={donateUrl} target="_blank" rel="noopener noreferrer" onClick={close}>{s.donate}</a>}
        <button className="linkbtn skin-news-x" onClick={close} aria-label={s.close} title={s.close}>✕</button>
      </div>
    </div>, document.body)
}

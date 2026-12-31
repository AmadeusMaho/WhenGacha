import { nativeFetch } from '../native-fetch.mjs'
// Correos de acceso de los Founders (quienes donaron cuando las skins eran de pago), enviados con la API de Resend (resend.com). Sin dependencias: una petición HTTP.
// Variables: RESEND_API_KEY, MAIL_FROM ("WhenGacha <no-reply@tu-dominio>", con el dominio verificado en Resend) y PUBLIC_URL
// (https://tu-dominio, sin barra final): de ahí sale el enlace del correo. No se usa la cabecera Host de la petición para que nadie
// pueda hacer que el correo apunte a otra web.

export const mailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM && /^https:\/\/[^/]+$/.test(process.env.PUBLIC_URL ?? ''))
export const publicUrl = () => process.env.PUBLIC_URL ?? ''

const T = {
  es: { subjectNew: '¡Gracias por apoyar WhenGacha! Tu insignia Founder', subject: 'Tu enlace para entrar como Founder a WhenGacha',
    hiNew: '¡Gracias por apoyar WhenGacha! 💛 Ya eres Founder.', hi: 'Aquí tienes tu enlace para poner tu insignia Founder en este dispositivo.',
    how: 'Ábrelo en el navegador donde quieras verla. Caduca en 30 minutos y sirve una sola vez.',
    again: 'Para entrar desde otro dispositivo, abre el pincel de la web y escribe este correo: te llegará otro enlace.',
    btn: 'Entrar', code: '¿Se abrió dentro de Gmail u otra app? Abre WhenGacha en tu navegador, pulsa el pincel → «¿Eres Founder?» y escribe este correo y este código:',
    ignore: 'Este enlace y el código son personales: no los compartas. Si no lo pediste tú, ignora este correo.' },
  en: { subjectNew: 'Thanks for supporting WhenGacha! Your Founder badge', subject: 'Your link to sign in to WhenGacha as a Founder',
    hiNew: 'Thanks for supporting WhenGacha! 💛 You are now a Founder.', hi: 'Here is your link to show your Founder badge on this device.',
    how: 'Open it in the browser where you want to see it. It expires in 30 minutes and works only once.',
    again: 'To sign in on another device, open the brush menu on the site and enter this email: you will get a new link.',
    btn: 'Sign in', code: 'Did it open inside Gmail or another app? Open WhenGacha in your browser, tap the brush → “Are you a Founder?” and enter this email and this code:',
    ignore: "This link and the code are personal: please don't share them. If you didn't ask for this, just ignore this email." },
  zh: { subjectNew: '感谢支持 WhenGacha！你的 Founder 徽章', subject: '你的 WhenGacha Founder 登录链接',
    hiNew: '感谢支持 WhenGacha！💛 你已成为 Founder。', hi: '这是在此设备上显示 Founder 徽章的链接。',
    how: '请在想显示徽章的浏览器中打开。链接 30 分钟后失效，且只能使用一次。',
    again: '要在其他设备登录，请打开网站上的画笔菜单并输入此邮箱，你会收到新的链接。',
    btn: '登录', code: '链接在 Gmail 或其他应用内打开了？请在浏览器中打开 WhenGacha，点击画笔 →「你是 Founder？」，输入此邮箱和下面的验证码：',
    ignore: '此链接和验证码仅供你本人使用，请勿分享。如果这不是你本人的操作，请忽略此邮件。' },
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

/** Envía el enlace de acceso y su código de 6 cifras (tokens.mjs, loginCode). `welcome`: es el primer correo, justo después del pago. */
export async function sendAccessLink(to, link, lang, welcome, code) {
  const t = T[lang] ?? T.es
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#1b1a17">
<h2 style="margin:0 0 12px">WhenGacha</h2><p>${esc(welcome ? t.hiNew : t.hi)}</p><p>${esc(t.how)}</p>
<p style="margin:24px 0"><a href="${esc(link)}" style="background:#d6ad5c;color:#2a1f08;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:700">${esc(t.btn)}</a></p>
${code ? `<p style="color:#333;font-size:14px;margin-bottom:6px">${esc(t.code)}</p>
<p style="font-size:30px;font-weight:700;letter-spacing:8px;margin:0 0 20px;font-family:Consolas,Menlo,monospace">${esc(code)}</p>` : ''}
<p style="color:#555;font-size:14px">${esc(t.again)}</p><p style="color:#888;font-size:13px">${esc(t.ignore)}</p></div>`
  const text = `${welcome ? t.hiNew : t.hi}\n\n${t.how}\n${link}\n\n${code ? `${t.code} ${code}\n\n` : ''}${t.again}\n${t.ignore}`
  const res = await nativeFetch('https://api.resend.com/emails', {
    method: 'POST', headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject: welcome ? t.subjectNew : t.subject, html, text }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) throw new Error(`resend → HTTP ${res.status}`)
}

// Plain HTML emails in Blush colours, no images. Every template also returns a
// plain-text version.

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)

export type Block =
  | { p: string }
  | { button: { href: string; label: string } }
  | { rows: [string, string][] }
  | { note: string }

export function render(title: string, blocks: Block[], brand = 'Sophenema') {
  const html = blocks
    .map((b) => {
      if ('p' in b) return `<p style="margin:0 0 16px;line-height:1.55">${esc(b.p).replace(/\n/g, '<br>')}</p>`
      if ('note' in b) return `<p style="margin:0 0 16px;color:#7a5a66;font-size:14px;line-height:1.5">${esc(b.note).replace(/\n/g, '<br>')}</p>`
      if ('button' in b)
        return `<p style="margin:24px 0"><a href="${esc(b.button.href)}" style="display:inline-block;background:#c2255c;color:#ffffff;text-decoration:none;font-weight:600;padding:14px 24px;border-radius:999px">${esc(b.button.label)}</a></p>`
      return `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 20px;font-size:15px">${b.rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:8px 0;border-bottom:1px solid #ebcfd8;color:#7a5a66;vertical-align:top">${esc(k)}</td><td style="padding:8px 0 8px 16px;border-bottom:1px solid #ebcfd8;text-align:right">${esc(v).replace(/\n/g, '<br>')}</td></tr>`,
        )
        .join('')}</table>`
    })
    .join('\n')

  const text = blocks
    .map((b) => {
      if ('p' in b) return b.p
      if ('note' in b) return b.note
      if ('button' in b) return `${b.button.label}: ${b.button.href}`
      return b.rows.map(([k, v]) => `${k}: ${v}`).join('\n')
    })
    .join('\n\n')

  return {
    html: `<!doctype html><html><body style="margin:0;background:#fbeff2;font-family:Inter,Segoe UI,Roboto,Arial,sans-serif;color:#2a1a20">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 24px;font-weight:800;font-size:20px;text-transform:lowercase">${esc(brand)}</p>
<div style="background:#ffffff;border:1px solid #ebcfd8;border-radius:16px;padding:28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.2">${esc(title)}</h1>
${html}
</div></div></body></html>`,
    text: `${title}\n\n${text}\n`,
  }
}

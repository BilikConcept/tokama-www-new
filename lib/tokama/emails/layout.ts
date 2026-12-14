// One modern, email-safe layout for every TOKAMA message (redesign 2026-11).
// Tables + inline styles only, so it renders the same in Gmail, Apple Mail and Outlook.

export const EMAIL_ORIGIN = "https://www.tokama.pl";

export function esc(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character] || character);
}

export type MailDetail = { label: string; value: string; strong?: boolean };

export type MailInput = {
  /** Hidden inbox preview line. */
  preheader?: string;
  /** Small label above the title, e.g. "Prośba o rezerwację". */
  eyebrow: string;
  title: string;
  /** Paragraphs (already escaped/HTML-safe). */
  intro?: string[];
  details?: MailDetail[];
  /** Highlighted big value, e.g. the total or a code. */
  highlight?: { label: string; value: string };
  /** Grey note box (HTML-safe). */
  note?: string;
  cta?: { label: string; href: string };
  /** Paragraphs after the CTA (HTML-safe). */
  outro?: string[];
  /** Raw extra HTML placed before the CTA (e.g. offer variants). */
  extra?: string;
  /** Show the film still under the logo (guest e-mails). */
  hero?: boolean;
  /** "host" e-mails get a compact internal footer. */
  audience?: "guest" | "host";
  locale?: "pl" | "en";
};

const font = `-apple-system,BlinkMacSystemFont,'Helvetica Neue',Helvetica,Arial,sans-serif`;
const ink = "#1f1f1f";
const muted = "#8a8a8a";
const soft = "#5f5f5f";
const line = "#ececec";
const stone = "#f6f6f6";

export function tokamaMail(input: MailInput) {
  const en = input.locale === "en";
  const p = (text: string) => `<p style="margin:0 0 14px;font-family:${font};font-size:15px;line-height:1.65;color:${soft};text-align:center;">${text}</p>`;

  const details = input.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0;border-collapse:separate;border-spacing:0;background:${stone};border-radius:16px;">
        ${input.details.map((row, index) => `<tr>
          <td style="padding:14px 20px;${index ? `border-top:1px solid #ebebeb;` : ""}font-family:${font};font-size:13px;color:${muted};">${row.label}</td>
          <td align="right" style="padding:14px 20px;${index ? `border-top:1px solid #ebebeb;` : ""}font-family:${font};font-size:${row.strong ? "17px" : "14px"};font-weight:${row.strong ? "600" : "500"};color:${ink};">${row.value}</td>
        </tr>`).join("")}
      </table>`
    : "";

  const highlight = input.highlight
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0;"><tr><td align="center" style="padding:22px 20px;border:1px solid ${line};border-radius:16px;">
        <div style="font-family:${font};font-size:12px;color:${muted};">${input.highlight.label}</div>
        <div style="margin-top:6px;font-family:${font};font-size:30px;font-weight:300;letter-spacing:-.5px;color:${ink};">${input.highlight.value}</div>
      </td></tr></table>`
    : "";

  const note = input.note
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0;"><tr><td style="padding:16px 20px;background:${stone};border-radius:14px;font-family:${font};font-size:13px;line-height:1.6;color:${soft};">${input.note}</td></tr></table>`
    : "";

  const cta = input.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:30px auto 4px;"><tr><td align="center" bgcolor="${ink}" style="border-radius:999px;">
        <a href="${esc(input.cta.href)}" style="display:inline-block;padding:16px 30px;font-family:${font};font-size:15px;font-weight:500;color:#ffffff;text-decoration:none;border-radius:999px;">${input.cta.label}&nbsp;&nbsp;&#8599;</a>
      </td></tr></table>`
    : "";

  const outro = (input.outro || []).map((text) => `<p style="margin:22px 0 0;font-family:${font};font-size:13px;line-height:1.6;color:${muted};text-align:center;">${text}</p>`).join("");

  // Headline laid over the film still. Clients without background images (e.g. Outlook for Windows)
  // fall back to the dark bgcolor, so the white headline always stays readable.
  const hero = input.hero
    ? `<tr><td style="padding:0 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-radius:18px;"><tr>
          <td background="${EMAIL_ORIGIN}/email/tokama-hero.gif" bgcolor="#2b2b2b" valign="bottom" height="320" style="height:320px;border-radius:18px;background-color:#2b2b2b;background-image:url('${EMAIL_ORIGIN}/email/tokama-hero.gif');background-size:cover;background-position:center;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:18px;"><tr>
              <td valign="bottom" height="320" style="height:320px;padding:0 28px 30px;border-radius:18px;background:rgba(0,0,0,.38);">
                <p style="margin:0 0 8px;font-family:${font};font-size:13px;color:rgba(255,255,255,.82);text-align:center;">${input.eyebrow}</p>
                <h1 style="margin:0;font-family:${font};font-size:34px;line-height:1.1;font-weight:300;letter-spacing:-.6px;color:#ffffff;text-align:center;">${input.title}</h1>
              </td>
            </tr></table>
          </td>
        </tr></table>
      </td></tr>`
    : "";

  const footer = input.audience === "host"
    ? `<tr><td style="padding:22px 32px 26px;font-family:${font};font-size:12px;line-height:1.6;color:${muted};text-align:center;">${en ? "Internal message · TOKAMA host panel" : "Wiadomość wewnętrzna · panel hosta TOKAMA"}</td></tr>`
    : `<tr><td style="padding:26px 32px 30px;border-top:1px solid ${line};text-align:center;">
        <img src="${EMAIL_ORIGIN}/email/tokama-logo.png" width="92" alt="TOKAMA" style="display:inline-block;width:92px;height:auto;border:0;opacity:.85;">
        <p style="margin:12px 0 0;font-family:${font};font-size:12px;line-height:1.7;color:${muted};">Windyki 116 · 14-200 Iława<br>
        <a href="mailto:booking@tokama.pl" style="color:${soft};text-decoration:none;">booking@tokama.pl</a> · <a href="tel:+48604811474" style="color:${soft};text-decoration:none;">+48 604 811 474</a><br>
        <a href="${EMAIL_ORIGIN}/" style="color:${soft};text-decoration:none;">tokama.pl</a></p>
      </td></tr>`;

  return `<!doctype html><html lang="${en ? "en" : "pl"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(input.title)}</title></head>
<body style="margin:0;padding:0;background:${stone};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(input.preheader || input.title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${stone};"><tr><td align="center" style="padding:32px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border-radius:24px;">
    <tr><td align="center" style="padding:30px 32px 24px;"><img src="${EMAIL_ORIGIN}/email/tokama-logo.png" width="132" alt="TOKAMA" style="display:inline-block;width:132px;height:auto;border:0;"></td></tr>
    ${hero}
    <tr><td style="padding:${input.hero ? "28px" : "34px"} 36px 8px;">
      ${input.hero ? "" : `<p style="margin:0 0 10px;font-family:${font};font-size:13px;color:${muted};text-align:center;">${input.eyebrow}</p>
      <h1 style="margin:0 0 18px;font-family:${font};font-size:32px;line-height:1.12;font-weight:300;letter-spacing:-.6px;color:${ink};text-align:center;">${input.title}</h1>`}
      ${(input.intro || []).map(p).join("")}
      ${details}${highlight}${input.extra || ""}${note}${cta}${outro}
    </td></tr>
    <tr><td style="height:28px;line-height:28px;">&nbsp;</td></tr>
    ${footer}
  </table>
</td></tr></table>
</body></html>`;
}

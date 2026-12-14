// Individual offer e-mail to the client. Redesign 2026-11: shared modern layout, same wording.
import { esc, tokamaMail } from "./layout";

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("pl-PL", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildIndividualOfferEmail(offer: any) {
  const variants = Array.isArray(offer.variants) ? offer.variants : [];
  const font = `-apple-system,BlinkMacSystemFont,'Helvetica Neue',Helvetica,Arial,sans-serif`;
  const rows = variants.map((variant: { label?: string; description?: string; total_cents?: number }, index: number) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0 0;border:1px solid #ececec;border-radius:16px;"><tr>
      <td style="padding:18px 20px;font-family:${font};">
        <div style="font-size:12px;color:#8a8a8a;">Oferta ${index + 1}</div>
        <div style="margin-top:4px;font-size:17px;color:#1f1f1f;">${esc(variant.label)}</div>
        ${variant.description ? `<div style="margin-top:4px;font-size:13px;line-height:1.5;color:#5f5f5f;">${esc(variant.description)}</div>` : ""}
      </td>
      <td align="right" style="padding:18px 20px;font-family:${font};font-size:20px;font-weight:300;color:#1f1f1f;white-space:nowrap;">${money(Number(variant.total_cents || 0), offer.currency)}</td>
    </tr></table>`).join("");
  const offerUrl = `https://www.tokama.pl/oferta/${offer.public_token}`;
  const html = tokamaMail({
    hero: true,
    eyebrow: `Oferta indywidualna · ${esc(offer.offer_number)} · przygotowana dla ${esc(offer.client_name)}`,
    title: esc(offer.title),
    intro: offer.introduction ? [esc(offer.introduction).replace(/\n/g, "<br>")] : [],
    extra: rows,
    note: offer.notes ? esc(offer.notes).replace(/\n/g, "<br>") : undefined,
    cta: { label: "Zobacz i zaakceptuj ofertę", href: offerUrl },
    outro: offer.valid_until ? [`Oferta ważna do ${esc(offer.valid_until)}.`] : [],
  });
  return { subject: `TOKAMA — ${offer.title || "oferta indywidualna"}`, html };
}

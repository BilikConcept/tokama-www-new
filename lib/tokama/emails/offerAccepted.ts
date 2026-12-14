// Individual offer accepted — e-mail to the host. Redesign 2026-11: shared modern layout, same wording.
import { esc, tokamaMail } from "./layout";
import { stayRange } from "./dates";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildOfferAcceptedEmail(offer: any, variant: any) {
  return {
    subject: `TOKAMA — zaakceptowano ${offer.offer_number}`,
    html: tokamaMail({
      audience: "host",
      eyebrow: "Akceptacja oferty indywidualnej",
      title: "Klient zaakceptował ofertę",
      intro: [`${esc(offer.client_name)} wybrał wariant „${esc(variant.label)}”.`],
      details: [
        { label: "Termin", value: offer.checkin && offer.checkout ? stayRange(offer.checkin, offer.checkout) : "—" },
        { label: "Numer oferty", value: esc(offer.offer_number) },
      ],
      cta: { label: "Otwórz oferty", href: "https://www.tokama.pl/admin/oferty-indywidualne" },
    }),
  };
}

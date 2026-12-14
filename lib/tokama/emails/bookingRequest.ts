// Booking request e-mails (guest + host). Redesign 2026-11: shared modern layout, same wording.
import { esc, tokamaMail } from "./layout";
import { stayRange } from "./dates";

export function buildGuestEmail(input: {
  locale: "pl" | "en";
  guestName: string;
  checkin: string;
  checkout: string;
  adults: number;
  children: number;
  housesCount: number;
  total: string;
}) {
  const isEnglish = input.locale === "en";
  const subject = isEnglish ? "TOKAMA — reservation request received" : "TOKAMA — otrzymaliśmy Twoją rezerwację";
  const intro = isEnglish
    ? "Thank you. We have received your reservation request. The host will verify availability and contact you with the next step."
    : "Dziękujemy. Otrzymaliśmy Twoją prośbę o rezerwację. Host zweryfikuje dostępność i skontaktuje się z Tobą z kolejnym krokiem.";
  const labels = isEnglish
    ? { guest: "Guest", stay: "Stay", guests: "Adults / Children", houses: "Houses", total: "Estimated total", payment: "Payment is not required yet. You will receive details after the host accepts your reservation." }
    : { guest: "Gość", stay: "Pobyt", guests: "Dorośli / Dzieci", houses: "Domki", total: "Szacunkowa suma", payment: "Płatność nie jest jeszcze wymagana. Szczegóły otrzymasz po akceptacji rezerwacji przez hosta." };

  const html = tokamaMail({
    locale: input.locale,
    hero: true,
    preheader: intro,
    eyebrow: isEnglish ? "Reservation request" : "Prośba o rezerwację",
    title: isEnglish ? "We have your request." : "Mamy Twoją prośbę.",
    intro: [intro],
    details: [
      { label: labels.guest, value: esc(input.guestName) },
      { label: labels.stay, value: stayRange(input.checkin, input.checkout, input.locale) },
      { label: labels.guests, value: `${input.adults} / ${input.children}` },
      { label: labels.houses, value: String(input.housesCount) },
      { label: labels.total, value: esc(input.total), strong: true },
    ],
    note: labels.payment,
  });

  const text = `${intro}

${labels.guest}: ${input.guestName}
${labels.stay}: ${stayRange(input.checkin, input.checkout, input.locale)}
${labels.guests}: ${input.adults} / ${input.children}
${labels.houses}: ${input.housesCount}
${labels.total}: ${input.total}
`;
  return { subject, html, text };
}

export function buildHostEmail(input: {
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkin: string;
  checkout: string;
  adults: number;
  children: number;
  housesCount: number;
  total: string;
}) {
  return {
    subject: "TOKAMA — nowa rezerwacja",
    html: tokamaMail({
      audience: "host",
      eyebrow: "Nowe zgłoszenie",
      title: "Nowa rezerwacja TOKAMA",
      intro: ["Gość wysłał prośbę o rezerwację. Sprawdź termin i zaakceptuj lub odrzuć ją w panelu."],
      details: [
        { label: "Gość", value: esc(input.guestName) },
        { label: "Kontakt", value: `<a href="mailto:${esc(input.guestEmail)}" style="color:#1f1f1f;">${esc(input.guestEmail)}</a><br>${esc(input.guestPhone)}` },
        { label: "Pobyt", value: stayRange(input.checkin, input.checkout) },
        { label: "Goście", value: `${input.adults} dorosłych · ${input.children} dzieci` },
        { label: "Domki", value: String(input.housesCount) },
        { label: "Szacunkowa suma", value: esc(input.total), strong: true },
      ],
      cta: { label: "Otwórz pobyty", href: "https://www.tokama.pl/admin/pobyty" },
    }),
    text: `Nowa rezerwacja TOKAMA

Gość: ${input.guestName}
Email: ${input.guestEmail}
Telefon: ${input.guestPhone}
Pobyt: ${stayRange(input.checkin, input.checkout)}
Dorośli: ${input.adults}
Dzieci: ${input.children}
Domki: ${input.housesCount}
Szacunkowa suma: ${input.total}
`,
  };
}

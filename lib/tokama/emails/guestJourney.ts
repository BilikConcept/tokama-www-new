// E-mails that were missing from the guest journey (redesign 2026-11).
// Wording follows the existing SMS messages so guests get the same information in both channels.
import { esc, EMAIL_ORIGIN, tokamaMail } from "./layout";
import { stayRange } from "./dates";

type Locale = "pl" | "en";

/** Host cancels a stay — sent next to the existing cancellation SMS. */
export function buildCancellationEmail(input: { locale: Locale; guestName?: string | null; publicCode?: string | null; checkin: string; checkout: string }) {
  const en = input.locale === "en";
  return {
    subject: en ? `TOKAMA — stay ${input.publicCode || ""} cancelled`.replace("  ", " ") : `TOKAMA — pobyt ${input.publicCode || ""} anulowany`.replace("  ", " "),
    html: tokamaMail({
      locale: input.locale,
      eyebrow: en ? "Stay cancelled" : "Pobyt anulowany",
      title: input.guestName ? (en ? `Dear ${esc(input.guestName)},` : `${esc(input.guestName)},`) : (en ? "Your stay has been cancelled." : "Twój pobyt został anulowany."),
      intro: [en ? "Your stay has been cancelled. If you have any questions, please contact the host." : "Twój pobyt został anulowany. W razie pytań skontaktuj się z hostem."],
      details: [
        ...(input.publicCode ? [{ label: en ? "Reservation" : "Rezerwacja", value: esc(input.publicCode) }] : []),
        { label: en ? "Dates" : "Termin", value: stayRange(input.checkin, input.checkout, input.locale) },
      ],
      note: en ? "If a payment was made, any refund will be confirmed in a separate message." : "Jeśli płatność została już wykonana, ewentualny zwrot potwierdzimy w osobnej wiadomości.",
      cta: { label: en ? "Choose another date" : "Wybierz inny termin", href: `${EMAIL_ORIGIN}/rezerwacja` },
    }),
  };
}

/** Before arrival — sent with the gate-code SMS by the cron job. */
export function buildArrivalEmail(input: { locale: Locale; guestName?: string | null; publicCode: string; gateCode: string; wicketCode?: string | null; checkinTime: string; checkin?: string | null; checkout?: string | null }) {
  const en = input.locale === "en";
  return {
    subject: en ? `TOKAMA — your arrival and gate code (${input.publicCode})` : `TOKAMA — przyjazd i kod do bramy (${input.publicCode})`,
    html: tokamaMail({
      locale: input.locale,
      hero: true,
      eyebrow: en ? "Before your arrival" : "Przed przyjazdem",
      title: en ? "See you at Tokama." : "Do zobaczenia w Tokamie.",
      intro: [en ? "Everything is ready for you. Below you will find your gate code and check-in time." : "Wszystko jest gotowe na Twój przyjazd. Poniżej znajdziesz kod do bramy i godzinę meldunku."],
      highlight: { label: en ? "Your gate code" : "Twój kod do bramy", value: esc(input.gateCode) },
      details: [
        ...(input.wicketCode ? [{ label: en ? "Pedestrian gate code" : "Kod do bramki", value: esc(input.wicketCode) }] : []),
        { label: en ? "Reservation number" : "Numer rezerwacji", value: esc(input.publicCode) },
        ...(input.checkin && input.checkout ? [{ label: en ? "Stay" : "Pobyt", value: stayRange(input.checkin, input.checkout, input.locale) }] : []),
        { label: en ? "Check-in" : "Meldunek", value: (en ? "from " : "od ") + esc(input.checkinTime) },
        { label: en ? "Address" : "Adres", value: "Windyki 116, 14-200 Iława" },
      ],
      cta: { label: en ? "Open in maps" : "Otwórz w mapach", href: "https://maps.google.com/?q=Windyki+116,+14-200+I%C5%82awa" },
      outro: [en ? "Please keep the gate code to yourself. If you need anything on the way, call us: +48 604 811 474." : "Prosimy nie udostępniać kodu osobom spoza rezerwacji. Gdyby coś było potrzebne w drodze, zadzwoń: +48 604 811 474."],
    }),
  };
}

/** Przelewy24 confirms the refund was booked. */
export function buildRefundCompletedEmail(input: { locale: Locale; guestName?: string | null; publicCode: string; amount: string }) {
  const en = input.locale === "en";
  return {
    subject: en ? `TOKAMA — refund for ${input.publicCode} completed` : `TOKAMA — zwrot za pobyt ${input.publicCode} zaksięgowany`,
    html: tokamaMail({
      locale: input.locale,
      eyebrow: en ? "Refund completed" : "Zwrot zaksięgowany",
      title: input.guestName ? (en ? `Dear ${esc(input.guestName)}, your refund is on its way.` : `${esc(input.guestName)}, zwrot jest w drodze.`) : (en ? "Your refund is on its way." : "Zwrot jest w drodze."),
      intro: [en ? "Przelewy24 has confirmed the refund. Depending on your bank, the funds usually appear within 1–3 business days." : "Przelewy24 potwierdziło zwrot. W zależności od banku środki zwykle pojawiają się w ciągu 1–3 dni roboczych."],
      highlight: { label: en ? "Refunded amount" : "Kwota zwrotu", value: esc(input.amount) },
      details: [{ label: en ? "Reservation" : "Rezerwacja", value: esc(input.publicCode) }],
      outro: [en ? "We hope to welcome you at TOKAMA another time." : "Mamy nadzieję, że jeszcze kiedyś ugościmy Cię w TOKAMIE."],
    }),
  };
}

/** Auto-reply to the person who sent the events form. */
export function buildEventAutoReplyEmail(input: { name: string; eventType?: string; eventDate?: string; guests?: string }) {
  return {
    subject: "TOKAMA — otrzymaliśmy Twoje zapytanie",
    html: tokamaMail({
      hero: true,
      eyebrow: "Zapytanie eventowe",
      title: `Dziękujemy, ${esc(input.name)}.`,
      intro: ["Otrzymaliśmy Twoje zapytanie o wydarzenie w TOKAMIE. Odpowiemy najszybciej, jak to możliwe — zwykle w ciągu jednego dnia roboczego."],
      details: [
        { label: "Rodzaj wydarzenia", value: esc(input.eventType || "—") },
        { label: "Planowany termin", value: esc(input.eventDate || "—") },
        { label: "Liczba gości", value: esc(input.guests || "—") },
      ],
      cta: { label: "Zobacz przestrzeń eventową", href: `${EMAIL_ORIGIN}/eventy` },
    }),
  };
}

/** Newsletter / Christmas-launch sign-up confirmation. */
export function buildSubscriptionEmail(input: { purpose: "newsletter" | "christmas_launch"; locale: Locale }) {
  const en = input.locale === "en";
  const christmas = input.purpose === "christmas_launch";
  return {
    subject: christmas ? (en ? "TOKAMA — we will let you know" : "TOKAMA — damy Ci znać") : (en ? "TOKAMA — welcome to our letters" : "TOKAMA — witaj w Listach z TOKAMY"),
    html: tokamaMail({
      locale: input.locale,
      hero: true,
      eyebrow: christmas ? "Christmas at TOKAMA" : (en ? "Letters from TOKAMA" : "Listy z TOKAMY"),
      title: christmas ? (en ? "You are on the list." : "Jesteś na liście.") : (en ? "Thank you for joining." : "Dziękujemy za zapis."),
      intro: [christmas
        ? (en ? "We will let you know as soon as Christmas packages are available." : "Damy Ci znać, gdy pakiety świąteczne będą dostępne.")
        : (en ? "From time to time we will send you news from the lake, seasonal offers and quiet inspiration." : "Od czasu do czasu wyślemy Ci wieści znad jeziora, sezonowe oferty i trochę spokojnej inspiracji.")],
      cta: { label: en ? "Visit TOKAMA" : "Odwiedź TOKAMĘ", href: `${EMAIL_ORIGIN}/` },
      outro: [en ? "Not you? Simply ignore this message — you will not receive anything else." : "To nie Ty? Po prostu zignoruj tę wiadomość — nic więcej nie wyślemy."],
    }),
  };
}

/** After the stay — ready to use; needs a scheduled trigger to be sent automatically. */
export function buildThankYouEmail(input: { locale: Locale; guestName: string }) {
  const en = input.locale === "en";
  return {
    subject: en ? "TOKAMA — thank you for your stay" : "TOKAMA — dziękujemy za pobyt",
    html: tokamaMail({
      locale: input.locale,
      hero: true,
      eyebrow: en ? "After your stay" : "Po pobycie",
      title: en ? `Thank you, ${esc(input.guestName)}.` : `Dziękujemy, ${esc(input.guestName)}.`,
      intro: [en ? "It was a pleasure to host you by the lake. We hope you are taking a bit of that calm back home." : "Było nam bardzo miło gościć Cię nad jeziorem. Mamy nadzieję, że zabierasz ze sobą trochę tego spokoju."],
      note: en ? "Your opinion helps us a lot — a few words in Google reviews mean a great deal to a small place like ours." : "Twoja opinia bardzo nam pomaga — kilka słów w opiniach Google to dla tak małego miejsca jak nasze naprawdę dużo.",
      cta: { label: en ? "Leave a review" : "Zostaw opinię", href: "https://www.google.com/search?q=TOKAMA+Windyki" },
      outro: [en ? "We would love to see you again — in any season." : "Chętnie ugościmy Cię ponownie — o każdej porze roku."],
    }),
  };
}

/** Stay card — reservation number + cottages, sent when the host assigns the stay number (replaces the SMS). */
export function buildStayCardEmail(input: { locale: Locale; guestName?: string | null; publicCode: string; houseCodes: string[] }) {
  const en = input.locale === "en";
  const houses = input.houseCodes.map((code) => String(code || "").trim().toUpperCase()).filter(Boolean).join(", ");
  const many = input.houseCodes.length > 1;
  return {
    subject: en ? `TOKAMA — your Stay Card (${input.publicCode})` : `TOKAMA — Twoja Karta Pobytu (${input.publicCode})`,
    html: tokamaMail({
      locale: input.locale,
      hero: true,
      eyebrow: en ? "Stay Card" : "Karta Pobytu",
      title: input.guestName ? (en ? `Welcome, ${esc(input.guestName)}.` : `Witaj, ${esc(input.guestName)}.`) : (en ? "Your Stay Card is ready." : "Twoja Karta Pobytu jest gotowa."),
      intro: [en
        ? "Use this number after scanning the QR code in your cottage to open your Stay Card. In the Stay Card you can order KANZAN Food & Cocktails and other services for your stay."
        : "Ten numer służy do otwarcia Karty Pobytu po zeskanowaniu QR w domku. W Karcie Pobytu zamówisz KANZAN Food & Cocktails i inne usługi na czas pobytu."],
      highlight: { label: en ? "Reservation number" : "Numer rezerwacji", value: esc(input.publicCode) },
      details: [{ label: en ? (many ? "Cottages" : "Cottage") : (many ? "Domki" : "Domek"), value: esc(houses) }],
      outro: [en ? "See you soon." : "Do zobaczenia."],
    }),
  };
}

/** KANZAN confirmed the order — guest gets a short "on its way" message (replaces the SMS). */
export function buildKanzanPreparingEmail(input: { guestName?: string | null; houseCode?: string | null }) {
  return {
    subject: "TOKAMA — Twoje zamówienie KANZAN jest przygotowywane",
    html: tokamaMail({
      eyebrow: "KANZAN Food & Cocktails",
      title: input.guestName ? `Dzień dobry, ${esc(input.guestName)}.` : "Dzień dobry.",
      intro: [`Twoje zamówienie KANZAN do domku ${esc(input.houseCode || "—")} jest przygotowywane.`],
      highlight: { label: "Szacowana dostawa", value: "ok. 60 minut" },
      outro: ["Smacznego — TOKAMA"],
    }),
  };
}

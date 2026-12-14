// Every e-mail TOKAMA sends, rendered with sample data for the admin "Maile" tab (redesign 2026-11).
// The builders are the same functions the API routes use, so the preview always matches what is sent.
import { buildDepositEmail, buildPaymentEmail } from "@/lib/payments/paymentEmail";
import { buildGuestEmail, buildHostEmail } from "./bookingRequest";
import { buildEventInquiryEmail } from "./eventInquiry";
import { buildIndividualOfferEmail } from "./individualOffer";
import { buildOfferAcceptedEmail } from "./offerAccepted";
import { buildPaymentConfirmedEmail } from "./paymentConfirmed";
import { buildRefundEmail } from "./refund";
import { buildRejectionEmail } from "./rejection";
import { buildKanzanOrderEmail } from "./kanzan";
import { buildArrivalEmail, buildKanzanPreparingEmail, buildStayCardEmail, buildCancellationEmail, buildEventAutoReplyEmail, buildRefundCompletedEmail, buildSubscriptionEmail, buildThankYouEmail } from "./guestJourney";

export type EmailLocale = "pl" | "en";
export type EmailPreview = {
  id: string;
  title: string;
  recipient: "guest" | "host";
  trigger: string;
  bilingual: boolean;
  /** Added in the 2026-11 redesign (was missing before). */
  isNew?: boolean;
  /** false = template ready, but nothing sends it automatically yet. */
  automatic?: boolean;
  from: string;
  build: (locale: EmailLocale) => { subject: string; html: string };
};

const sample = {
  guestName: "Anna Kowalska",
  guestEmail: "anna.kowalska@example.com",
  guestPhone: "+48 600 100 200",
  checkin: "2026-12-23",
  checkout: "2026-12-27",
  publicCode: "TKM-2412",
};

const bookingFrom = "Rezerwacje | TOKAMA <booking@tokama.pl>";
const systemFrom = "TOKAMA <noreply@tokama.pl>";

export const emailCatalog: EmailPreview[] = [
  {
    id: "booking-request-guest",
    title: "Otrzymaliśmy Twoją prośbę",
    recipient: "guest",
    trigger: "Gość wysyła prośbę o rezerwację na stronie.",
    bilingual: true,
    from: bookingFrom,
    build: (locale) => buildGuestEmail({ locale, guestName: sample.guestName, checkin: sample.checkin, checkout: sample.checkout, adults: 4, children: 2, housesCount: 1, total: "4 800 zł" }),
  },
  {
    id: "booking-request-host",
    title: "Nowa rezerwacja",
    recipient: "host",
    trigger: "Kopia nowej prośby o rezerwację dla hosta.",
    bilingual: false,
    from: bookingFrom,
    build: () => buildHostEmail({ guestName: sample.guestName, guestEmail: sample.guestEmail, guestPhone: sample.guestPhone, checkin: sample.checkin, checkout: sample.checkout, adults: 4, children: 2, housesCount: 1, total: "4 800 zł" }),
  },
  {
    id: "stay-accepted-payment",
    title: "Pobyt zaakceptowany — link do płatności",
    recipient: "guest",
    trigger: "Host akceptuje pobyt albo wysyła nowy link do płatności.",
    bilingual: true,
    from: bookingFrom,
    build: (locale) => buildPaymentEmail({ locale, guestName: sample.guestName, publicCode: sample.publicCode, checkin: sample.checkin, checkout: sample.checkout, amount: "4 800 zł", paymentPageUrl: "https://tokama.pl/platnosc/TKM-2412" }),
  },
  {
    id: "stay-accepted-deposit",
    title: "Pobyt zaakceptowany — zadatek",
    recipient: "guest",
    trigger: "Host akceptuje pobyt z zadatkiem (kwotowym lub procentowym) zamiast pełnej płatności.",
    bilingual: true,
    isNew: true,
    from: bookingFrom,
    build: (locale) => buildDepositEmail({ locale, guestName: sample.guestName, publicCode: sample.publicCode, checkin: sample.checkin, checkout: sample.checkout, depositAmount: "1 440 zł", totalAmount: "4 800 zł", remainingAmount: "3 360 zł", percent: 30, paymentPageUrl: "https://tokama.pl/platnosc/TKM-2412" }),
  },
  {
    id: "booking-confirmed",
    title: "Rezerwacja potwierdzona",
    recipient: "guest",
    trigger: "Płatność została zaksięgowana.",
    bilingual: true,
    from: bookingFrom,
    build: (locale) => buildPaymentConfirmedEmail({ public_code: sample.publicCode, guest_name: sample.guestName, checkin: sample.checkin, checkout: sample.checkout }, locale),
  },
  {
    id: "booking-rejected",
    title: "Informacja o pobycie (odrzucenie)",
    recipient: "guest",
    trigger: "Host odrzuca prośbę — przykład z powodem „termin niedostępny”.",
    bilingual: true,
    from: bookingFrom,
    build: (locale) => buildRejectionEmail({ locale, guestName: sample.guestName, checkin: sample.checkin, checkout: sample.checkout, reason: "dates_unavailable" }),
  },
  {
    id: "refund",
    title: "Zwrot zlecony",
    recipient: "guest",
    trigger: "Host zleca zwrot przez Przelewy24.",
    bilingual: true,
    from: bookingFrom,
    build: (locale) => buildRefundEmail({ public_code: sample.publicCode, guest_name: sample.guestName, checkin: sample.checkin, checkout: sample.checkout }, locale),
  },
  {
    id: "individual-offer",
    title: "Oferta indywidualna",
    recipient: "guest",
    trigger: "Wysłanie oferty indywidualnej z panelu.",
    bilingual: false,
    from: bookingFrom,
    build: () => buildIndividualOfferEmail({
      title: "Święta w TOKAMA dla rodziny Kowalskich",
      offer_number: "OF-2026-014",
      client_name: sample.guestName,
      checkin: sample.checkin,
      checkout: sample.checkout,
      guests: 6,
      currency: "PLN",
      valid_until: "2026-11-30",
      public_token: "przyklad",
      introduction: "Przygotowaliśmy dla Państwa dwa warianty świątecznego pobytu nad jeziorem.",
      notes: "Cena obejmuje sprzątanie końcowe i dostęp do strefy relaksu.",
      variants: [
        { label: "Jeden domek", description: "Do 7 osób, śniadania w cenie.", total_cents: 480000 },
        { label: "Dwa domki", description: "Więcej przestrzeni dla całej rodziny.", total_cents: 860000 },
      ],
    }),
  },
  {
    id: "offer-accepted-host",
    title: "Oferta zaakceptowana",
    recipient: "host",
    trigger: "Klient akceptuje wariant oferty indywidualnej.",
    bilingual: false,
    from: systemFrom,
    build: () => buildOfferAcceptedEmail(
      { offer_number: "OF-2026-014", client_name: sample.guestName, client_email: sample.guestEmail, checkin: sample.checkin, checkout: sample.checkout, currency: "PLN" },
      { label: "Jeden domek", total_cents: 480000 },
    ),
  },
  {
    id: "event-inquiry",
    title: "Zapytanie eventowe",
    recipient: "host",
    trigger: "Ktoś wysyła formularz na stronie Eventy.",
    bilingual: false,
    from: systemFrom,
    build: () => buildEventInquiryEmail({ name: "Marek Nowak", email: "marek.nowak@example.com", phone: "+48 600 300 400", eventType: "Urodziny", eventDate: "2027-05-15", guests: "35", message: "Dzień dobry, planujemy przyjęcie urodzinowe na około 35 osób." }),
  },
  {
    id: "arrival",
    title: "Przyjazd i kod do bramy",
    recipient: "guest",
    trigger: "Automatycznie przed przyjazdem (zadanie cron) — kod do bramy i godzina meldunku.",
    bilingual: true,
    isNew: true,
    from: bookingFrom,
    build: (locale) => buildArrivalEmail({ locale, guestName: sample.guestName, publicCode: sample.publicCode, gateCode: "4821#", checkinTime: "15:00", checkin: sample.checkin, checkout: sample.checkout }),
  },
  {
    id: "cancellation",
    title: "Pobyt anulowany",
    recipient: "guest",
    trigger: "Host anuluje pobyt w panelu.",
    bilingual: true,
    isNew: true,
    from: bookingFrom,
    build: (locale) => buildCancellationEmail({ locale, guestName: sample.guestName, publicCode: sample.publicCode, checkin: sample.checkin, checkout: sample.checkout }),
  },
  {
    id: "refund-completed",
    title: "Zwrot zaksięgowany",
    recipient: "guest",
    trigger: "Przelewy24 potwierdza, że zwrot został wykonany.",
    bilingual: true,
    isNew: true,
    from: bookingFrom,
    build: (locale) => buildRefundCompletedEmail({ locale, guestName: sample.guestName, publicCode: sample.publicCode, amount: "4 800,00 zł" }),
  },
  {
    id: "event-auto-reply",
    title: "Potwierdzenie zapytania eventowego",
    recipient: "guest",
    trigger: "Ktoś wysyła formularz Eventy — automatyczna odpowiedź do nadawcy.",
    bilingual: false,
    isNew: true,
    from: bookingFrom,
    build: () => buildEventAutoReplyEmail({ name: "Marek Nowak", eventType: "Urodziny", eventDate: "2027-05-15", guests: "35" }),
  },
  {
    id: "subscription-christmas",
    title: "Zapis na powiadomienie świąteczne",
    recipient: "guest",
    trigger: "Nowy zapis na powiadomienie o pakietach świątecznych.",
    bilingual: true,
    isNew: true,
    from: bookingFrom,
    build: (locale) => buildSubscriptionEmail({ purpose: "christmas_launch", locale }),
  },
  {
    id: "subscription-newsletter",
    title: "Zapis do Listów z TOKAMY",
    recipient: "guest",
    trigger: "Nowy zapis do newslettera w stopce strony.",
    bilingual: true,
    isNew: true,
    from: bookingFrom,
    build: (locale) => buildSubscriptionEmail({ purpose: "newsletter", locale }),
  },
  {
    id: "thank-you",
    title: "Dziękujemy za pobyt",
    recipient: "guest",
    trigger: "Szablon gotowy — wymaga jeszcze automatycznej wysyłki dzień po wyjeździe (nowe zadanie cron).",
    bilingual: true,
    isNew: true,
    automatic: false,
    from: bookingFrom,
    build: (locale) => buildThankYouEmail({ locale, guestName: sample.guestName }),
  },
  {
    id: "stay-card",
    title: "Karta Pobytu",
    recipient: "guest",
    trigger: "Host nadaje numer pobytu i przypisuje domek.",
    bilingual: true,
    isNew: true,
    from: bookingFrom,
    build: (locale) => buildStayCardEmail({ locale, guestName: sample.guestName, publicCode: sample.publicCode, houseCodes: ["TO"] }),
  },
  {
    id: "kanzan-preparing",
    title: "Zamówienie KANZAN w przygotowaniu",
    recipient: "guest",
    trigger: "KANZAN potwierdza zamówienie z Karty Pobytu.",
    bilingual: false,
    isNew: true,
    from: bookingFrom,
    build: () => buildKanzanPreparingEmail({ guestName: "Anna", houseCode: "TO" }),
  },
  {
    id: "kanzan-order",
    title: "Zamówienie dla KANZAN",
    recipient: "host",
    trigger: "Host przekazuje zamówienie z Karty Pobytu do KANZAN (adres z KANZAN_ORDER_EMAIL).",
    bilingual: false,
    isNew: true,
    from: bookingFrom,
    build: () => buildKanzanOrderEmail({ houseCode: "TO", reservationCode: sample.publicCode, guestFirstName: "Anna", amount: "186 zł", link: "https://www.tokama.pl/kanzan/realizacja/przyklad", items: [{ name: "Ramen shoyu", quantity: 2 }, { name: "Yuzu spritz", quantity: 2 }] }),
  },
];

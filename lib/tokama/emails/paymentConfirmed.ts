// Booking confirmed (paid) e-mail. Redesign 2026-11: shared modern layout, same wording.
import { esc, tokamaMail } from "./layout";
import { stayRange } from "./dates";

export function buildPaymentConfirmedEmail(reservation: { public_code: string; guest_name: string; checkin: string; checkout: string }, locale: "pl" | "en") {
  const english = locale === "en";
  return {
    subject: english ? `TOKAMA — booking ${reservation.public_code} confirmed` : `TOKAMA — rezerwacja ${reservation.public_code} potwierdzona`,
    html: tokamaMail({
      locale,
      hero: true,
      eyebrow: english ? "Booking confirmed" : "Rezerwacja potwierdzona",
      title: english ? `See you soon, ${esc(reservation.guest_name)}.` : `Do zobaczenia, ${esc(reservation.guest_name)}.`,
      intro: [english ? "We have received your payment and your stay is confirmed." : "Otrzymaliśmy płatność, a Twój pobyt jest potwierdzony."],
      highlight: { label: english ? "Reservation number" : "Numer rezerwacji", value: esc(reservation.public_code) },
      details: [{ label: english ? "Stay" : "Pobyt", value: stayRange(reservation.checkin, reservation.checkout, locale) }],
      outro: [english ? "We remain at your disposal throughout your stay. If you need anything, simply contact us." : "Przez cały pobyt jesteśmy do Twojej dyspozycji. Jeśli będziesz czegoś potrzebować, po prostu skontaktuj się z nami."],
    }),
  };
}

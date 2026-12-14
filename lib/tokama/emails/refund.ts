// Refund requested e-mail. Redesign 2026-11: shared modern layout, same wording.
import { esc, tokamaMail } from "./layout";
import { stayRange } from "./dates";

export function buildRefundEmail(reservation: { public_code: string; guest_name: string; checkin: string; checkout: string }, locale: "pl" | "en") {
  const english = locale === "en";
  return {
    subject: english ? `TOKAMA — refund for ${reservation.public_code}` : `TOKAMA — zwrot za pobyt ${reservation.public_code}`,
    html: tokamaMail({
      locale,
      eyebrow: english ? "Refund requested" : "Zwrot zlecony",
      title: english ? `Dear ${esc(reservation.guest_name)},` : `${esc(reservation.guest_name)}, zwrot został zlecony.`,
      intro: [english ? "We have submitted the refund through Przelewy24. The funds will return through the original payment method." : "Zleciliśmy zwrot przez Przelewy24. Środki wrócą tą samą metodą, którą opłacono rezerwację."],
      details: [
        { label: english ? "Reservation" : "Rezerwacja", value: esc(reservation.public_code) },
        { label: english ? "Stay" : "Pobyt", value: stayRange(reservation.checkin, reservation.checkout, locale) },
      ],
    }),
  };
}

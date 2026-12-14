// Rejection e-mail. Redesign 2026-11: shared modern layout, same wording.
import { esc, tokamaMail } from "./layout";
import { stayRange } from "./dates";
export type RejectionReason =
  | "dates_unavailable"
  | "capacity_unavailable"
  | "minimum_stay"
  | "private_event"
  | "other";

export const rejectionReasons: Record<
  RejectionReason,
  {
    pl: string;
    en: string;
  }
> = {
  dates_unavailable: {
    pl: "Wybrany termin nie jest już dostępny.",
    en: "The selected dates are no longer available.",
  },
  capacity_unavailable: {
    pl: "Nie mamy dostępnego odpowiedniego domku dla tej liczby gości.",
    en: "We do not have a suitable house available for this number of guests.",
  },
  minimum_stay: {
    pl: "Wybrany pobyt nie spełnia minimalnej liczby nocy.",
    en: "The selected stay does not meet the minimum night requirement.",
  },
  private_event: {
    pl: "W tym terminie obiekt jest zarezerwowany na wydarzenie prywatne.",
    en: "The property is reserved for a private event during these dates.",
  },
  other: {
    pl: "Rezerwacja nie mogła zostać przyjęta.",
    en: "The reservation could not be accepted.",
  },
};

export function buildRejectionEmail(input: { locale:"pl"|"en"; guestName:string; checkin:string; checkout:string; reason:RejectionReason }) {
  const english = input.locale === "en";
  const reasonText = rejectionReasons[input.reason][input.locale];
  return {
    subject: english ? "TOKAMA — update about your stay" : "TOKAMA — informacja o Twoim pobycie",
    html: tokamaMail({
      locale: input.locale,
      eyebrow: english ? "Reservation update" : "Informacja o rezerwacji",
      title: english ? `Dear ${esc(input.guestName)},` : `${esc(input.guestName)},`,
      intro: [english ? "Unfortunately, we cannot confirm your stay for the selected dates." : "Niestety nie możemy potwierdzić Twojego pobytu w wybranym terminie."],
      details: [
        { label: english ? "Dates" : "Termin", value: stayRange(input.checkin, input.checkout, input.locale) },
        { label: english ? "Reason" : "Powód", value: reasonText },
      ],
      outro: [english ? "You are warmly invited to choose another date." : "Zapraszamy do wyboru innego terminu — chętnie pomożemy znaleźć najlepszą alternatywę."],
      cta: { label: english ? "Choose another date" : "Wybierz inny termin", href: "https://www.tokama.pl/rezerwacja" },
    }),
  };
}

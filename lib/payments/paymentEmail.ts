// Stay accepted + payment link e-mail. Redesign 2026-11: shared modern layout, same wording.
import { esc, tokamaMail } from "@/lib/tokama/emails/layout";
import { stayRange } from "@/lib/tokama/emails/dates";

type Locale = "pl" | "en";

export function buildPaymentEmail(input: { locale?: string; guestName:string; publicCode:string; checkin:string; checkout:string; amount:string; paymentPageUrl:string }) {
  const locale: Locale = input.locale === "en" ? "en" : "pl";
  const english = locale === "en";
  return {
    subject: english ? `TOKAMA — stay ${input.publicCode} confirmed` : `TOKAMA — pobyt ${input.publicCode} zaakceptowany`,
    html: tokamaMail({
      locale,
      hero: true,
      eyebrow: english ? "Stay confirmed" : "Pobyt zaakceptowany",
      title: english ? `Dear ${esc(input.guestName)}, your dates are confirmed.` : `${esc(input.guestName)}, termin jest potwierdzony.`,
      intro: [english ? "Complete the payment using the secure link below." : "Dokończ rezerwację, korzystając z bezpiecznego linku do płatności."],
      details: [
        { label: english ? "Reservation" : "Rezerwacja", value: esc(input.publicCode) },
        { label: english ? "Stay" : "Pobyt", value: stayRange(input.checkin, input.checkout, locale) },
        { label: english ? "Amount" : "Kwota", value: esc(input.amount), strong: true },
      ],
      cta: { label: english ? "Go to payment" : "Przejdź do płatności", href: input.paymentPageUrl },
      outro: [english ? "If you need any help, we are at your disposal." : "Jeśli potrzebujesz pomocy, jesteśmy do Twojej dyspozycji."],
    }),
  };
}

/** Stay accepted + deposit (part of the total) — same layout as the full-payment e-mail. */
export function buildDepositEmail(input: { locale?: string; guestName:string; publicCode:string; checkin:string; checkout:string; depositAmount:string; totalAmount:string; remainingAmount:string; percent?: number | null; paymentPageUrl:string }) {
  const locale: Locale = input.locale === "en" ? "en" : "pl";
  const english = locale === "en";
  const percent = input.percent ? ` (${String(input.percent).replace(".", english ? "." : ",")}%)` : "";
  return {
    subject: english ? `TOKAMA — stay ${input.publicCode} confirmed, deposit due` : `TOKAMA — pobyt ${input.publicCode} zaakceptowany, zadatek do wpłaty`,
    html: tokamaMail({
      locale,
      hero: true,
      preheader: english ? `Pay the ${input.depositAmount} deposit to secure your stay.` : `Wpłać zadatek ${input.depositAmount}, aby zabezpieczyć pobyt.`,
      eyebrow: english ? "Stay confirmed" : "Pobyt zaakceptowany",
      title: english ? `Dear ${esc(input.guestName)}, your dates are confirmed.` : `${esc(input.guestName)}, termin jest potwierdzony.`,
      intro: [english ? "To secure your booking, pay the deposit using the secure link below." : "Aby zabezpieczyć rezerwację, wpłać zadatek, korzystając z bezpiecznego linku do płatności."],
      details: [
        { label: english ? "Reservation" : "Rezerwacja", value: esc(input.publicCode) },
        { label: english ? "Stay" : "Pobyt", value: stayRange(input.checkin, input.checkout, locale) },
        { label: english ? "Stay value" : "Wartość pobytu", value: esc(input.totalAmount) },
        { label: (english ? "Deposit" : "Zadatek") + esc(percent), value: esc(input.depositAmount), strong: true },
        { label: english ? "Remaining, paid on arrival" : "Do zapłaty na miejscu", value: esc(input.remainingAmount) },
      ],
      cta: { label: english ? "Pay deposit" : "Wpłać zadatek", href: input.paymentPageUrl },
      outro: [english ? "The remaining amount is settled on arrival. If you need any help, we are at your disposal." : "Pozostałą kwotę uregulujesz na miejscu, w dniu przyjazdu. Jeśli potrzebujesz pomocy, jesteśmy do Twojej dyspozycji."],
    }),
  };
}

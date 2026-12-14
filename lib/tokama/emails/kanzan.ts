// KANZAN order for the restaurant partner (replaces the vendor SMS, redesign 2026-11).
import { esc, tokamaMail } from "./layout";

export function buildKanzanOrderEmail(input: { houseCode: string; reservationCode: string; guestFirstName: string; amount: string; link: string; items?: { name: string; quantity: number }[]; note?: string | null }) {
  const list = (input.items || []).map((item) => `${item.quantity} × ${esc(item.name)}`).join("<br>");
  return {
    subject: `TOKAMA · zamówienie do potwierdzenia — domek ${input.houseCode}`,
    html: tokamaMail({
      audience: "host",
      eyebrow: "TOKAMA · zamówienie do potwierdzenia",
      title: `Domek ${esc(input.houseCode)}`,
      intro: ["Nowe zamówienie z Karty Pobytu. Potwierdź je jednym kliknięciem — gość dostanie informację, że zamówienie jest przygotowywane."],
      details: [
        { label: "Rezerwacja", value: esc(input.reservationCode) },
        { label: "Gość", value: esc(input.guestFirstName) },
        ...(list ? [{ label: "Pozycje", value: list }] : []),
        { label: "Kwota", value: esc(input.amount), strong: true },
      ],
      note: input.note ? esc(input.note).replace(/\n/g, "<br>") : undefined,
      cta: { label: "Zobacz szczegóły i potwierdź", href: input.link },
    }),
  };
}

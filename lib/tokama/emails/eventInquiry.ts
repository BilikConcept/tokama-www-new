// Event inquiry e-mail to the host. Redesign 2026-11: shared modern layout, same wording.
import { esc, tokamaMail } from "./layout";

export function buildEventInquiryEmail({ name, email, phone, eventType, eventDate, guests, message }: { name: string; email: string; phone: string; eventType: string; eventDate: string; guests: string; message: string }) {
  return {
    subject: `Zapytanie eventowe — ${name}`,
    html: tokamaMail({
      audience: "host",
      eyebrow: "Nowe zapytanie eventowe",
      title: esc(name),
      details: [
        { label: "E-mail", value: `<a href="mailto:${esc(email)}" style="color:#1f1f1f;">${esc(email)}</a>` },
        { label: "Telefon", value: esc(phone || "—") },
        { label: "Rodzaj wydarzenia", value: esc(eventType || "—") },
        { label: "Planowany termin", value: esc(eventDate || "—") },
        { label: "Liczba gości", value: esc(guests || "—") },
      ],
      note: esc(message).replace(/\n/g, "<br>"),
      cta: { label: "Odpowiedz", href: `mailto:${email}` },
    }),
  };
}

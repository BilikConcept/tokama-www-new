import { NextResponse } from "next/server";
import { requireHostRole } from "@/lib/tokama/hostRole";
import { getTokamaGateCodes } from "@/lib/tokama/gateCode";
import { sendTokamaEmail } from "@/lib/tokamaNotifications";
import { esc, tokamaMail } from "@/lib/tokama/emails/layout";
import { stayRange } from "@/lib/tokama/emails/dates";

export const dynamic = "force-dynamic";

const ACTIVE = ["requested", "approved", "accepted", "payment_sent", "paid", "confirmed"];
const HOUSES = ["TO", "KA", "MA"];
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

/**
 * iOS app 2026-11: manual reservation (phone call, walk-in, e-mail). Confirmed straight away; the guest gets a
 * confirmation from the booking@tokama.pl mailbox (SMTP from the panel, Resend as fallback) and — like every
 * stay — the arrival e-mail with the gate codes on the arrival day.
 */
export async function POST(request: Request) {
  const auth = await requireHostRole(request, ["admin"]);
  if (!auth.ok) return auth.response;
  const db = auth.db;
  const b = await request.json().catch(() => null);

  const checkin = String(b?.checkin || "").trim();
  const checkout = String(b?.checkout || "").trim();
  const houses: string[] = [...new Set<string>((Array.isArray(b?.houses) ? b.houses : []).map((h: unknown) => String(h).toUpperCase()))].filter((h) => HOUSES.includes(h));
  const guestName = String(b?.guest_name || "").trim().slice(0, 120);
  const guestEmail = String(b?.guest_email || "").trim().toLowerCase().slice(0, 200);
  const guestPhone = String(b?.guest_phone || "").trim().slice(0, 40);
  const adults = Math.max(1, Math.min(40, Number(b?.adults) || 1));
  const children = Math.max(0, Math.min(40, Number(b?.children) || 0));
  const amountCents = Math.max(0, Math.round(Number(b?.amount_cents) || 0));
  const payment = ["paid", "unpaid", "cash_on_arrival"].includes(b?.payment) ? String(b.payment) : "unpaid";
  const note = String(b?.note || "").trim().slice(0, 1000);
  const locale = b?.locale === "en" ? "en" : "pl";
  const sendEmail = b?.send_email !== false;

  if (!isDate(checkin) || !isDate(checkout) || checkout <= checkin) return NextResponse.json({ ok: false, message: "Wybierz poprawny termin (wyjazd po przyjeździe)." }, { status: 400 });
  if (!houses.length) return NextResponse.json({ ok: false, message: "Wybierz co najmniej jeden domek." }, { status: 400 });
  if (!guestName) return NextResponse.json({ ok: false, message: "Podaj imię i nazwisko gościa." }, { status: 400 });
  if (guestEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) return NextResponse.json({ ok: false, message: "Nieprawidłowy adres e-mail." }, { status: 400 });
  if (sendEmail && !guestEmail) return NextResponse.json({ ok: false, message: "Podaj e-mail gościa albo wyłącz wysyłkę potwierdzenia." }, { status: 400 });

  const { data: houseRows, error: houseError } = await db.from("tokama_houses").select("id, code").in("code", houses);
  if (houseError || (houseRows || []).length !== houses.length) return NextResponse.json({ ok: false, message: houseError?.message || "Nie znaleziono domku." }, { status: 400 });
  const houseIds = houseRows!.map((h) => h.id);

  // Conflicts: other stays and date blocks on the same cottages.
  const { data: overlaps } = await db.from("tokama_reservations").select("id").lt("checkin", checkout).gt("checkout", checkin).in("status", ACTIVE);
  if (overlaps?.length) {
    const { data: taken } = await db.from("tokama_reservation_houses").select("house_id").in("reservation_id", overlaps.map((o) => o.id)).in("house_id", houseIds);
    if (taken?.length) {
      const codes = houseRows!.filter((h) => taken.some((t) => t.house_id === h.id)).map((h) => h.code).join(", ");
      return NextResponse.json({ ok: false, message: `Domek ${codes} jest już zajęty w tym terminie.` }, { status: 409 });
    }
  }
  const { data: blocks } = await db.from("tokama_house_date_blocks").select("*").lt("start_date", checkout).gt("end_date", checkin);
  const blocked = (blocks || []).filter((bl) => houseIds.includes(bl.house_id) || houses.includes(String(bl.house_code || "").toUpperCase()));
  if (blocked.length) return NextResponse.json({ ok: false, message: "W tym terminie domek ma blokadę. Usuń ją najpierw w Blokadach." }, { status: 409 });

  // Next TOK-#### number.
  const { data: codes } = await db.from("tokama_reservations").select("public_code").like("public_code", "TOK-%").order("created_at", { ascending: false }).limit(500);
  const max = Math.max(0, ...(codes || []).map((c) => Number(String(c.public_code).replace(/\D/g, "")) || 0));
  const publicCode = `TOK-${String(max + 1).padStart(4, "0")}`;

  const nights = Math.round((Date.parse(`${checkout}T12:00:00Z`) - Date.parse(`${checkin}T12:00:00Z`)) / 86_400_000);
  const gate = (await getTokamaGateCodes(db)).gate;
  const now = new Date().toISOString();
  const { data: reservation, error } = await db.from("tokama_reservations").insert({
    source: "host",
    status: "confirmed",
    public_code: publicCode,
    locale,
    checkin, checkout, nights, adults, children,
    houses_count: houses.length,
    guest_name: guestName,
    guest_email: guestEmail || null,
    guest_phone: guestPhone || null,
    guest_message: note || "Rezerwacja dodana ręcznie w aplikacji TOKAMA.",
    currency: "PLN",
    stay_price_cents: amountCents,
    addons_price_cents: 0,
    total_estimated_cents: amountCents,
    host_final_amount_cents: amountCents,
    payment_method: payment === "cash_on_arrival" ? "cash_on_arrival" : "manual",
    payment_status: payment === "paid" ? "paid" : payment === "cash_on_arrival" ? "cash_on_arrival" : "unpaid",
    payment_confirmed_at: payment === "paid" ? now : null,
    gate_code: gate,
    gate_code_sms_send_at: new Date(`${checkin}T09:00:00Z`).toISOString(), // ~3 h before 15:00 check-in (Warsaw)
  }).select("*").single();
  if (error || !reservation) return NextResponse.json({ ok: false, message: error?.message || "Nie udało się dodać rezerwacji." }, { status: 500 });

  const { error: linkError } = await db.from("tokama_reservation_houses").insert(houseIds.map((house_id) => ({ reservation_id: reservation.id, house_id })));
  if (linkError) {
    await db.from("tokama_reservations").delete().eq("id", reservation.id);
    return NextResponse.json({ ok: false, message: linkError.message }, { status: 500 });
  }

  let emailed = false, emailError: string | null = null;
  if (sendEmail && guestEmail) {
    const en = locale === "en";
    try {
      await sendTokamaEmail({
        to: guestEmail,
        subject: en ? `TOKAMA — your stay is confirmed (${publicCode})` : `TOKAMA — pobyt potwierdzony (${publicCode})`,
        html: tokamaMail({
          locale, hero: true,
          eyebrow: en ? "Reservation confirmed" : "Rezerwacja potwierdzona",
          title: en ? "We look forward to seeing you." : "Czekamy na Ciebie.",
          intro: [en ? `Hello ${esc(guestName)}, your stay at TOKAMA is confirmed.` : `Dzień dobry ${esc(guestName)}, Twój pobyt w TOKAMA jest potwierdzony.`],
          highlight: { label: en ? "Reservation number" : "Numer rezerwacji", value: esc(publicCode) },
          details: [
            { label: en ? "Stay" : "Pobyt", value: stayRange(checkin, checkout, locale) },
            { label: en ? "Cottages" : "Domki", value: esc(houses.join(", ")) },
            { label: en ? "Guests" : "Goście", value: `${adults}${children ? ` + ${children}` : ""}` },
            ...(amountCents ? [{ label: en ? "Amount" : "Kwota", value: new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 0 }).format(amountCents / 100) + (payment === "paid" ? (en ? " · paid" : " · opłacone") : payment === "cash_on_arrival" ? (en ? " · on arrival" : " · płatne na miejscu") : "") }] : []),
            { label: en ? "Address" : "Adres", value: "Windyki 116, 14-200 Iława" },
          ],
          outro: [en ? "On the day of arrival we will e-mail you the gate code. Questions? Call +48 604 811 474." : "W dniu przyjazdu wyślemy Ci e-mailem kod do bramy. Pytania? Zadzwoń: +48 604 811 474."],
        }),
      });
      emailed = true;
    } catch (e) {
      emailError = e instanceof Error ? e.message : "Nie udało się wysłać e-maila.";
    }
  }

  return NextResponse.json({ ok: true, reservation, emailed, emailError }, { status: 201 });
}

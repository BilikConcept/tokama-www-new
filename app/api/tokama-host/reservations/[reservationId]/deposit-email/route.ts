import { NextResponse } from "next/server";
import { requireHostApi } from "@/lib/tokama/hostApi";
import { buildDepositEmail } from "@/lib/payments/paymentEmail";
import { sendTokamaEmail } from "@/lib/tokamaNotifications";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ reservationId: string }> };

function getBaseUrl() { return (process.env.TOKAMA_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""); }
function formatMoney(cents: number, currency = "PLN") { return new Intl.NumberFormat("pl-PL", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100); }

// Podgląd i testowa wysyłka maila „zadatek do wpłaty” — nic nie zmienia w rezerwacji.
export async function POST(request: Request, context: RouteContext) {
  const auth = await requireHostApi(request);
  if (!auth.ok) return auth.response;

  const { reservationId } = await context.params;
  const body = await request.json().catch(() => null);
  const mode = body?.mode === "test" ? "test" : "preview";

  const { data: reservation, error } = await auth.supabase
    .from("tokama_reservations")
    .select("id, public_code, locale, guest_name, checkin, checkout, currency, total_estimated_cents, host_final_amount_cents")
    .eq("id", reservationId)
    .single();
  if (error || !reservation) return NextResponse.json({ ok: false, message: "Nie znaleziono rezerwacji." }, { status: 404 });

  const totalCents = Number(reservation.host_final_amount_cents) || Number(reservation.total_estimated_cents) || 0;
  const amountCents = Number(body?.amount_cents);
  if (!Number.isInteger(amountCents) || amountCents < 100 || amountCents >= totalCents) {
    return NextResponse.json({ ok: false, message: "Zadatek musi być niższy niż wartość pobytu i wynosić co najmniej 1 zł." }, { status: 400 });
  }

  const currency = reservation.currency || "PLN";
  const publicCode = reservation.public_code || reservation.id;
  const percent = Number(body?.deposit_percent);
  const email = buildDepositEmail({
    locale: reservation.locale,
    guestName: reservation.guest_name,
    publicCode,
    checkin: reservation.checkin,
    checkout: reservation.checkout,
    depositAmount: formatMoney(amountCents, currency),
    totalAmount: formatMoney(totalCents, currency),
    remainingAmount: formatMoney(totalCents - amountCents, currency),
    percent: Number.isFinite(percent) && percent > 0 ? percent : null,
    paymentPageUrl: `${getBaseUrl()}/platnosc/${encodeURIComponent(publicCode)}`,
  });

  if (mode === "preview") return NextResponse.json({ ok: true, subject: email.subject, html: email.html });

  const to = String(body?.to || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return NextResponse.json({ ok: false, message: "Podaj poprawny adres e-mail." }, { status: 400 });

  try {
    await sendTokamaEmail({ to, subject: `[TEST] ${email.subject}`, html: email.html });
  } catch (sendError) {
    return NextResponse.json({ ok: false, message: sendError instanceof Error ? sendError.message : "Nie udało się wysłać testu." }, { status: 502 });
  }
  return NextResponse.json({ ok: true, sentTo: to });
}

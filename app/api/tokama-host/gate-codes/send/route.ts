import { NextResponse } from "next/server";
import { requireHostRole } from "@/lib/tokama/hostRole";
import { getTokamaGateCodes } from "@/lib/tokama/gateCode";
import { sendTokamaEmail } from "@/lib/tokamaNotifications";
import { buildArrivalEmail } from "@/lib/tokama/emails/guestJourney";

export const dynamic = "force-dynamic";
const ACTIVE = ["approved", "accepted", "payment_sent", "paid", "confirmed"];

/**
 * "Wyślij teraz": e-mail the gate + wicket codes now.
 * body { reservation_id } → that guest only; otherwise everyone arriving today or staying right now.
 */
export async function POST(request: Request) {
  const auth = await requireHostRole(request, ["admin"]);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const reservationId = String(body?.reservation_id || "").trim();
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });

  let query = auth.db.from("tokama_reservations").select("id, public_code, locale, guest_email, guest_name, checkin, checkout, checkin_time").in("status", ACTIVE).not("guest_email", "is", null);
  query = reservationId ? query.eq("id", reservationId) : query.lte("checkin", today).gt("checkout", today);
  const { data: stays, error } = await query.limit(40);
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  if (!stays?.length) return NextResponse.json({ ok: false, message: reservationId ? "Ten pobyt nie ma adresu e-mail albo nie jest aktywny." : "Dziś nie ma gości z adresem e-mail." }, { status: 404 });

  const codes = await getTokamaGateCodes(auth.db);
  const sent: string[] = [], failed: string[] = [];
  for (const r of stays) {
    try {
      await sendTokamaEmail({
        to: r.guest_email,
        ...buildArrivalEmail({ locale: r.locale === "en" ? "en" : "pl", guestName: r.guest_name, publicCode: r.public_code || "—", gateCode: codes.gate, wicketCode: codes.wicket, checkinTime: String(r.checkin_time || "15:00").slice(0, 5), checkin: r.checkin, checkout: r.checkout }),
      });
      await auth.db.from("tokama_reservations").update({ gate_code: codes.gate, gate_code_sms_sent_at: new Date().toISOString() }).eq("id", r.id);
      sent.push(r.guest_name || r.public_code || r.id);
    } catch (e) {
      failed.push(`${r.guest_name || r.id}: ${e instanceof Error ? e.message : "błąd"}`);
    }
  }
  return NextResponse.json({ ok: failed.length === 0, sent, failed, message: `Wysłano ${sent.length}${failed.length ? `, błędy: ${failed.length}` : ""}.` }, { status: failed.length && !sent.length ? 500 : 200 });
}

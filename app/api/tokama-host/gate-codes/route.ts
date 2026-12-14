import { NextResponse } from "next/server";
import { requireHostRole } from "@/lib/tokama/hostRole";
import { getTokamaGateCodes } from "@/lib/tokama/gateCode";

export const dynamic = "force-dynamic";

/** Global gate + wicket codes (one for everyone, sent to guests on the arrival day). */
export async function GET(request: Request) {
  const auth = await requireHostRole(request, ["admin"]);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ ok: true, ...(await getTokamaGateCodes(auth.db)) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const auth = await requireHostRole(request, ["admin"]);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const gate = String(body?.gate || "").trim();
  const wicket = String(body?.wicket || "").trim();
  if (!/^\d{3,4}$/.test(gate)) return NextResponse.json({ ok: false, message: "Kod do bramy: 3–4 cyfry." }, { status: 400 });
  if (wicket && !/^\d{3,4}$/.test(wicket)) return NextResponse.json({ ok: false, message: "Kod do bramki: 3–4 cyfry." }, { status: 400 });
  const current = await getTokamaGateCodes(auth.db);
  if (!current.settingsId) return NextResponse.json({ ok: false, message: "Brak wiersza ustawień rezerwacji." }, { status: 500 });
  const now = new Date().toISOString();
  const { error } = await auth.db.from("tokama_booking_settings").update({ gate_code: gate, wicket_code: wicket || null, gate_codes_updated_at: now }).eq("id", current.settingsId);
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  // Upcoming stays keep the code on their row (used by the stay card) — refresh it.
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
  await auth.db.from("tokama_reservations").update({ gate_code: gate, updated_at: now }).gte("checkout", today).not("gate_code", "is", null);
  return NextResponse.json({ ok: true, gate, wicket: wicket || null, updatedAt: now });
}

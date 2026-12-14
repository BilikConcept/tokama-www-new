import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isHostApiRequest, unauthorizedResponse } from "@/lib/tokama/hostAuth";

export const dynamic = "force-dynamic";

/** Upcoming stays imported from Booking.com / AlohaCamp calendars (iCal: dates + cottage only, no guest data). */
export async function GET(request: Request) {
  if (!(await isHostApiRequest(request))) return unauthorizedResponse();
  const db = getSupabaseAdmin();
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
  const [events, houses, connections] = await Promise.all([
    db.from("tokama_external_calendar_events").select("id, provider, house_id, start_date, end_date, summary, updated_at").gte("end_date", today).order("start_date", { ascending: true }).limit(120),
    db.from("tokama_houses").select("id, code, name"),
    db.from("tokama_calendar_connections").select("provider, is_active, last_synced_at, last_status"),
  ]);
  if (events.error) return NextResponse.json({ ok: false, message: events.error.message }, { status: 500 });
  const houseById = new Map((houses.data || []).map((h) => [h.id, h]));
  const stays = (events.data || []).map((e) => ({
    id: e.id,
    provider: e.provider,
    house: houseById.get(e.house_id)?.name || houseById.get(e.house_id)?.code || "Domek",
    checkin: e.start_date,
    checkout: e.end_date,
    summary: e.summary,
  }));
  const conn = connections.data || [];
  const lastSynced = conn.map((c) => c.last_synced_at).filter(Boolean).sort().pop() || null;
  return NextResponse.json({ ok: true, today, stays, providers: [...new Set(conn.filter((c) => c.is_active).map((c) => c.provider))], lastSynced }, { headers: { "Cache-Control": "no-store" } });
}

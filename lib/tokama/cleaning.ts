import type { SupabaseClient } from "@supabase/supabase-js";

export const CLEANING_AREAS = ["TO", "KA", "MA", "SALA"] as const;
export type CleaningArea = (typeof CLEANING_AREAS)[number];
export const CLEANING_BUCKET = "cleaning-photos";
const ACTIVE = ["approved", "accepted", "payment_sent", "paid", "confirmed"];

/**
 * Creates one "to clean" task per cottage for every stay that checks out today (and yesterday, in case the
 * cron missed it). Idempotent. Returns the tasks created now (so the caller can notify housekeepers).
 */
export async function ensureCheckoutCleaningTasks(db: SupabaseClient) {
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
  const { data: stays, error } = await db.from("tokama_reservations").select("id, checkout, guest_name, public_code").in("checkout", [yesterday, today]).in("status", ACTIVE);
  if (error || !stays?.length) return [];
  const ids = stays.map((s) => s.id);
  const [houses, existing] = await Promise.all([
    db.from("tokama_reservation_houses").select("reservation_id, house:tokama_houses(code)").in("reservation_id", ids),
    db.from("tokama_cleaning_tasks").select("reservation_id, area").in("reservation_id", ids),
  ]);
  if (houses.error || existing.error) return [];
  const have = new Set((existing.data || []).map((t) => `${t.reservation_id}:${t.area}`));
  const rows: { area: string; due_date: string; reservation_id: string; note: string | null }[] = [];
  for (const h of houses.data || []) {
    const house = Array.isArray(h.house) ? h.house[0] : h.house;
    const area = String((house as { code?: string } | null)?.code || "").toUpperCase();
    if (!CLEANING_AREAS.includes(area as CleaningArea) || have.has(`${h.reservation_id}:${area}`)) continue;
    const stay = stays.find((s) => s.id === h.reservation_id)!;
    rows.push({ area, due_date: stay.checkout, reservation_id: stay.id, note: `Po wyjeździe ${stay.public_code || ""}`.trim() });
    have.add(`${h.reservation_id}:${area}`);
  }
  if (!rows.length) return [];
  const { data: created } = await db.from("tokama_cleaning_tasks").insert(rows).select("*");
  return created || [];
}

/** Rooms to photograph per area (seeded in the migration, editable in the table). */
export async function cleaningRooms(db: SupabaseClient) {
  const { data } = await db.from("tokama_cleaning_rooms").select("area, name, sort_order").order("sort_order");
  const byArea: Record<string, string[]> = {};
  for (const r of data || []) (byArea[r.area] ||= []).push(r.name);
  return byArea;
}

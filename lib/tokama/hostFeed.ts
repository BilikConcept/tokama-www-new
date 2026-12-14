import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Notification centre feed (redesign 2026-11, same idea as mmhairshop): built live from existing tables,
 * so nothing new has to be written when something happens. Shared by GET /api/tokama-host/notifications
 * and the push cron (every item is pushed to the iPhone app once). `reservation_id` / `code` let the app
 * open the exact stay the notification is about.
 */
export type HostFeedItem = {
  id: string;
  created_at: string;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  todo: boolean;
  reservation_id?: string | null;
  code?: string | null;
  cleaning_task_id?: string | null;
};

const money = (cents: number) => new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 0 }).format((cents || 0) / 100);
const day = (iso: string | null) => (iso ? new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`)) : "—");
const range = (a: string | null, b: string | null) => `${day(a)} – ${day(b)}`;
export const AREA_LABEL: Record<string, string> = { TO: "Domek TO", KA: "Domek KA", MA: "Domek MA", SALA: "Sala bankietowa" };

export async function buildHostFeed(db: SupabaseClient, days = 30): Promise<HostFeedItem[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
  const items: HostFeedItem[] = [];

  const [reservations, refunds, orders, services, offers, subscribers, arrivals, cleaning] = await Promise.all([
    db.from("tokama_reservations").select("id, public_code, status, payment_status, guest_name, checkin, checkout, total_estimated_cents, created_at, updated_at, payment_confirmed_at").or(`created_at.gte.${since},payment_confirmed_at.gte.${since},updated_at.gte.${since}`).order("created_at", { ascending: false }).limit(120),
    db.from("tokama_payment_requests").select("id, reservation_id, public_code, refund_amount_cents, refunded_at").gte("refunded_at", since).limit(40),
    db.from("tokama_onsite_orders").select("id, public_code, status, guest_total_cents, total_cents, created_at, sent_to_kanzan_at, delivered_at, cancelled_at").gte("created_at", since).order("created_at", { ascending: false }).limit(60),
    db.from("tokama_onsite_service_requests").select("*").gte("created_at", since).order("created_at", { ascending: false }).limit(60),
    db.from("tokama_individual_offers").select("id, offer_number, client_name, accepted_at").gte("accepted_at", since).limit(40),
    db.from("tokama_subscriptions").select("email, subscribed_at").gte("subscribed_at", since).order("subscribed_at", { ascending: false }).limit(40),
    db.from("tokama_reservations").select("id, public_code, guest_name, checkout, houses_count").eq("checkin", today).in("status", ["confirmed", "accepted", "paid"]).limit(10),
    // Table exists after migration 20261118170000; before that the query just errors and is skipped.
    db.from("tokama_cleaning_tasks").select("id, area, due_date, status, completed_at, created_at").or(`created_at.gte.${since},completed_at.gte.${since}`).limit(60),
  ]);

  for (const r of reservations.data || []) {
    const name = r.guest_name || "Gość";
    const ref = { reservation_id: r.id, code: r.public_code || null };
    if (r.created_at >= since) items.push({ id: `res-${r.id}`, created_at: r.created_at, kind: "request", title: `Nowa prośba o rezerwację — ${name}`, body: `${range(r.checkin, r.checkout)} · ${money(r.total_estimated_cents)}${r.public_code ? ` · ${r.public_code}` : ""}`, href: "/admin/pobyty", todo: r.status === "requested", ...ref });
    if (r.payment_confirmed_at && r.payment_confirmed_at >= since) items.push({ id: `paid-${r.id}`, created_at: r.payment_confirmed_at, kind: "paid", title: `Płatność przyjęta — ${name}`, body: `${r.public_code || ""} · ${range(r.checkin, r.checkout)}`, href: "/admin/pobyty", todo: false, ...ref });
    if (["cancelled", "rejected"].includes(r.status) && r.updated_at >= since) items.push({ id: `cxl-${r.id}`, created_at: r.updated_at, kind: "cancelled", title: `${r.status === "rejected" ? "Prośba odrzucona" : "Pobyt anulowany"} — ${name}`, body: `${r.public_code || ""} · ${range(r.checkin, r.checkout)}`, href: "/admin/pobyty", todo: false, ...ref });
  }
  for (const p of refunds.data || []) items.push({ id: `ref-${p.id}`, created_at: p.refunded_at, kind: "paid", title: "Zwrot zaksięgowany", body: `${p.public_code || ""} · ${money(p.refund_amount_cents)}`, href: "/admin/pobyty", todo: false, reservation_id: p.reservation_id || null, code: p.public_code || null });
  for (const o of orders.data || []) {
    const open = !o.sent_to_kanzan_at && !o.delivered_at && !o.cancelled_at;
    items.push({ id: `ord-${o.id}`, created_at: o.created_at, kind: "order", title: "Zamówienie KANZAN z Karty Pobytu", body: `${o.public_code || ""} · ${money(o.guest_total_cents || o.total_cents)}`, href: "/admin/pobyty", todo: open, code: o.public_code || null });
  }
  for (const s of services.data || []) {
    const status = String(s.status || "");
    items.push({ id: `srv-${s.id}`, created_at: s.created_at, kind: "order", title: "Prośba gościa z Karty Pobytu", body: [s.public_code, s.note || s.message || s.notes].filter(Boolean).join(" · ") || "Nowa prośba o usługę", href: "/admin/pobyty", todo: ["new", "pending", "requested", "open"].includes(status), reservation_id: s.reservation_id || null, code: s.public_code || null });
  }
  for (const o of offers.data || []) items.push({ id: `off-${o.id}`, created_at: o.accepted_at, kind: "paid", title: `Oferta zaakceptowana — ${o.client_name || ""}`.trim(), body: o.offer_number || "", href: "/admin/oferty-indywidualne", todo: true });
  for (const s of subscribers.data || []) items.push({ id: `sub-${s.email}-${s.subscribed_at}`, created_at: s.subscribed_at, kind: "system", title: "Nowy zapis do newslettera", body: s.email, href: "/admin/newsletter", todo: false });
  for (const a of arrivals.data || []) items.push({ id: `arr-${a.id}-${today}`, created_at: `${today}T06:00:00.000Z`, kind: "arrival", title: `Dziś przyjazd — ${a.guest_name || "Gość"}`, body: `${a.public_code || ""} · wyjazd ${day(a.checkout)}`, href: "/admin/pobyty", todo: false, reservation_id: a.id, code: a.public_code || null });
  for (const c of cleaning.error ? [] : cleaning.data || []) {
    const label = AREA_LABEL[c.area] || c.area;
    if (c.completed_at && c.completed_at >= since) items.push({ id: `cln-done-${c.id}`, created_at: c.completed_at, kind: "cleaning", title: `Posprzątane — ${label}`, body: "Zdjęcia pokoi są w zakładce Sprzątanie.", href: null, todo: false, cleaning_task_id: c.id });
  }

  items.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return items.slice(0, 80);
}

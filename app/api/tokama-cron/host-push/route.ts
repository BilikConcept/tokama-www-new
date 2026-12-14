import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { buildHostFeed, AREA_LABEL } from "@/lib/tokama/hostFeed";
import { pushToIos } from "@/lib/tokama/apns";
import { ensureCheckoutCleaningTasks } from "@/lib/tokama/cleaning";

export const dynamic = "force-dynamic";

function isAuthorized(request: Request) {
  if (process.env.NODE_ENV !== "production") return true;
  const secret = process.env.CRON_SECRET || process.env.TOKAMA_CRON_SECRET;
  if (!secret) return false;
  const bearer = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  return bearer === secret || request.headers.get("x-tokama-secret") === secret;
}

/**
 * Every minute: push every new notification-feed item to the owner's iPhone (once — hostapp_push_log), and
 * create "to clean" tasks for today's checkouts, pushing them to the housekeepers.
 * First run only seeds the log (no flood of old items).
 */
export async function GET(request: Request) {
  if (!isAuthorized(request)) return NextResponse.json({ ok: false, message: "Unauthorized." }, { status: 401 });
  const db = getSupabaseAdmin();

  const { count, error: logError } = await db.from("hostapp_push_log").select("item_id", { count: "exact", head: true });
  if (logError) return NextResponse.json({ ok: false, message: "Push log missing — run migration 20261118170000." }, { status: 500 });

  const feed = await buildHostFeed(db, 2);
  const { data: logged } = await db.from("hostapp_push_log").select("item_id").in("item_id", feed.map((i) => i.id).concat("__none__"));
  const seen = new Set((logged || []).map((l) => l.item_id));
  const fresh = feed.filter((i) => !seen.has(i.id));
  if (fresh.length) await db.from("hostapp_push_log").upsert(fresh.map((i) => ({ item_id: i.id, audience: "admin", title: i.title })), { onConflict: "item_id", ignoreDuplicates: true });

  let pushed = 0;
  if (count) {
    for (const item of fresh.slice(0, 10).reverse()) {
      const extra = { code: item.code || null, href: item.href || null, kind: item.kind };
      const target = item.reservation_id ? { type: "reservation" as const, id: item.reservation_id, ...extra } : item.cleaning_task_id ? { type: "cleaning" as const, id: item.cleaning_task_id, ...extra } : { type: "notifications" as const, ...extra };
      pushed += await pushToIos("admin", item.title, item.body, target, item.kind);
    }
    if (fresh.length > 10) pushed += await pushToIos("admin", "TOKAMA", `I jeszcze ${fresh.length - 10} innych powiadomień.`);
  }

  const created = await ensureCheckoutCleaningTasks(db).catch(() => []);
  for (const task of created) {
    const { error } = await db.from("hostapp_push_log").insert({ item_id: `cln-new-${task.id}`, audience: "housekeeper", title: "Do posprzątania" });
    if (!error) pushed += await pushToIos("housekeeper", "Do posprzątania", `${AREA_LABEL[task.area] || task.area} — gość wyjechał.`, { type: "cleaning", id: task.id }, "cleaning");
  }

  return NextResponse.json({ ok: true, fresh: fresh.length, seeded: !count, cleaningTasks: created.length, pushed });
}

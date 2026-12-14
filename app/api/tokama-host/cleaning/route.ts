import { NextResponse } from "next/server";
import { requireHostRole } from "@/lib/tokama/hostRole";
import { CLEANING_AREAS, cleaningRooms, ensureCheckoutCleaningTasks } from "@/lib/tokama/cleaning";
import { pushToIos } from "@/lib/tokama/apns";
import { AREA_LABEL } from "@/lib/tokama/hostFeed";

export const dynamic = "force-dynamic";

/** Housekeeping board: open tasks (+ recently finished) with photo counts. Admins and housekeepers. */
export async function GET(request: Request) {
  const auth = await requireHostRole(request, ["admin", "housekeeper"]);
  if (!auth.ok) return auth.response;
  await ensureCheckoutCleaningTasks(auth.db).catch(() => []);
  const since = new Date(Date.now() - (auth.role === "admin" ? 14 : 1) * 86_400_000).toISOString();
  const [open, done, rooms] = await Promise.all([
    auth.db.from("tokama_cleaning_tasks").select("*").in("status", ["todo", "in_progress"]).order("due_date").limit(50),
    auth.db.from("tokama_cleaning_tasks").select("*").eq("status", "done").gte("completed_at", since).order("completed_at", { ascending: false }).limit(40),
    cleaningRooms(auth.db),
  ]);
  if (open.error) return NextResponse.json({ ok: false, message: open.error.message }, { status: 500 });
  const tasks = [...(open.data || []), ...(done.data || [])];
  const ids = tasks.map((t) => t.id);
  const { data: photos } = ids.length ? await auth.db.from("tokama_cleaning_photos").select("task_id, room").in("task_id", ids) : { data: [] };
  const withCounts = tasks.map((t) => {
    const mine = (photos || []).filter((p) => p.task_id === t.id);
    const perRoom: Record<string, number> = {};
    for (const p of mine) perRoom[p.room] = (perRoom[p.room] || 0) + 1;
    return { ...t, label: AREA_LABEL[t.area] || t.area, photo_count: mine.length, photos_per_room: perRoom, rooms: rooms[t.area] || [] };
  });
  return NextResponse.json({ ok: true, role: auth.role, tasks: withCounts }, { headers: { "Cache-Control": "no-store" } });
}

/** Admin adds a task by hand (e.g. the banquet hall after an event). */
export async function POST(request: Request) {
  const auth = await requireHostRole(request, ["admin"]);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const area = String(body?.area || "").toUpperCase();
  const due = String(body?.due_date || "").trim() || new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
  if (!CLEANING_AREAS.includes(area as (typeof CLEANING_AREAS)[number])) return NextResponse.json({ ok: false, message: "Wybierz domek TO, KA, MA albo salę bankietową." }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return NextResponse.json({ ok: false, message: "Nieprawidłowa data." }, { status: 400 });
  const { data, error } = await auth.db.from("tokama_cleaning_tasks").insert({ area, due_date: due, note: String(body?.note || "").slice(0, 300) || null, created_by: auth.user.id }).select("*").single();
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  await pushToIos("housekeeper", "Do posprzątania", `${AREA_LABEL[area]}${body?.note ? ` — ${String(body.note).slice(0, 80)}` : ""}`, { type: "cleaning", id: data.id }, "cleaning");
  await auth.db.from("hostapp_push_log").insert({ item_id: `cln-new-${data.id}`, audience: "housekeeper", title: "Do posprzątania" });
  return NextResponse.json({ ok: true, task: data }, { status: 201 });
}

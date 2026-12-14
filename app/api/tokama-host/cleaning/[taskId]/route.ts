import { NextResponse } from "next/server";
import { requireHostRole } from "@/lib/tokama/hostRole";
import { CLEANING_BUCKET, cleaningRooms } from "@/lib/tokama/cleaning";
import { pushToIos } from "@/lib/tokama/apns";
import { AREA_LABEL } from "@/lib/tokama/hostFeed";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ taskId: string }> };

/** One task with its rooms and photos (signed URLs, valid 1 h). */
export async function GET(request: Request, ctx: Ctx) {
  const auth = await requireHostRole(request, ["admin", "housekeeper"]);
  if (!auth.ok) return auth.response;
  const { taskId } = await ctx.params;
  const { data: task, error } = await auth.db.from("tokama_cleaning_tasks").select("*").eq("id", taskId).maybeSingle();
  if (error || !task) return NextResponse.json({ ok: false, message: "Nie znaleziono zadania." }, { status: 404 });
  const [{ data: photos }, rooms] = await Promise.all([
    auth.db.from("tokama_cleaning_photos").select("id, room, storage_path, created_at").eq("task_id", taskId).order("created_at"),
    cleaningRooms(auth.db),
  ]);
  const paths = (photos || []).map((p) => p.storage_path);
  const { data: signed } = paths.length ? await auth.db.storage.from(CLEANING_BUCKET).createSignedUrls(paths, 3600) : { data: [] };
  const urlByPath = new Map((signed || []).map((s) => [s.path, s.signedUrl]));
  return NextResponse.json({
    ok: true,
    task: { ...task, label: AREA_LABEL[task.area] || task.area, rooms: rooms[task.area] || [] },
    photos: (photos || []).map((p) => ({ id: p.id, room: p.room, created_at: p.created_at, url: urlByPath.get(p.storage_path) || null })),
  }, { headers: { "Cache-Control": "no-store" } });
}

/** body { action: "start" | "done" | "reopen" | "cancel" } — cancel/reopen are admin only. */
export async function POST(request: Request, ctx: Ctx) {
  const auth = await requireHostRole(request, ["admin", "housekeeper"]);
  if (!auth.ok) return auth.response;
  const { taskId } = await ctx.params;
  const action = String((await request.json().catch(() => null))?.action || "");
  const now = new Date().toISOString();
  const { data: task } = await auth.db.from("tokama_cleaning_tasks").select("*").eq("id", taskId).maybeSingle();
  if (!task) return NextResponse.json({ ok: false, message: "Nie znaleziono zadania." }, { status: 404 });

  let patch: Record<string, unknown>;
  if (action === "start") patch = { status: "in_progress", started_at: task.started_at || now, started_by: task.started_by || auth.user.id };
  else if (action === "done") {
    const { count } = await auth.db.from("tokama_cleaning_photos").select("id", { count: "exact", head: true }).eq("task_id", taskId);
    if (!count) return NextResponse.json({ ok: false, message: "Dodaj najpierw zdjęcia pokoi." }, { status: 400 });
    patch = { status: "done", completed_at: now, completed_by: auth.user.id };
  } else if (action === "reopen" && auth.role === "admin") patch = { status: "todo", completed_at: null, completed_by: null };
  else if (action === "cancel" && auth.role === "admin") patch = { status: "cancelled" };
  else return NextResponse.json({ ok: false, message: "Nieznana akcja." }, { status: 400 });

  const { data, error } = await auth.db.from("tokama_cleaning_tasks").update({ ...patch, updated_at: now }).eq("id", taskId).select("*").single();
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  if (action === "done") {
    // Instant push to the owner; logged so the feed cron does not send it a second time.
    const { error: logError } = await auth.db.from("hostapp_push_log").insert({ item_id: `cln-done-${taskId}`, audience: "admin", title: "Posprzątane" });
    if (!logError) await pushToIos("admin", `Posprzątane — ${AREA_LABEL[task.area] || task.area}`, "Zobacz zdjęcia pokoi w aplikacji.", { type: "cleaning", id: taskId }, "cleaning");
  }
  return NextResponse.json({ ok: true, task: data });
}

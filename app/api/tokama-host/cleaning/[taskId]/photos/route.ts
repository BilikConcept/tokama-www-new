import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireHostRole } from "@/lib/tokama/hostRole";
import { CLEANING_BUCKET } from "@/lib/tokama/cleaning";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ taskId: string }> };

/**
 * Photos go straight from the phone to Supabase Storage (no size limit on our server):
 *  1. { step: "prepare", room, count } → signed upload URLs (no limit on how many photos per room)
 *  2. phone PUTs each JPEG to its URL
 *  3. { step: "confirm", room, paths } → photos are attached to the task
 */
export async function POST(request: Request, ctx: Ctx) {
  const auth = await requireHostRole(request, ["admin", "housekeeper"]);
  if (!auth.ok) return auth.response;
  const { taskId } = await ctx.params;
  const body = await request.json().catch(() => null);
  const room = String(body?.room || "").trim().slice(0, 60);
  if (!room) return NextResponse.json({ ok: false, message: "Wybierz pokój." }, { status: 400 });
  const { data: task } = await auth.db.from("tokama_cleaning_tasks").select("id, status").eq("id", taskId).maybeSingle();
  if (!task) return NextResponse.json({ ok: false, message: "Nie znaleziono zadania." }, { status: 404 });

  if (body?.step === "prepare") {
    const count = Math.min(Math.max(Number(body?.count) || 1, 1), 30); // per request; the app sends more batches if needed
    const uploads = [];
    for (let i = 0; i < count; i++) {
      const path = `${taskId}/${randomUUID()}.jpg`;
      const { data, error } = await auth.db.storage.from(CLEANING_BUCKET).createSignedUploadUrl(path);
      if (error || !data) return NextResponse.json({ ok: false, message: error?.message || "Nie udało się przygotować wysyłki." }, { status: 500 });
      uploads.push({ path, url: data.signedUrl });
    }
    if (task.status === "todo") await auth.db.from("tokama_cleaning_tasks").update({ status: "in_progress", started_at: new Date().toISOString(), started_by: auth.user.id }).eq("id", taskId);
    return NextResponse.json({ ok: true, uploads });
  }

  if (body?.step === "confirm") {
    const paths: string[] = (Array.isArray(body?.paths) ? body.paths : []).map(String).filter((p: string) => p.startsWith(`${taskId}/`));
    if (!paths.length) return NextResponse.json({ ok: false, message: "Brak zdjęć." }, { status: 400 });
    const { error } = await auth.db.from("tokama_cleaning_photos").upsert(paths.map((storage_path) => ({ task_id: taskId, room, storage_path, uploaded_by: auth.user.id })), { onConflict: "storage_path", ignoreDuplicates: true });
    if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, added: paths.length });
  }

  return NextResponse.json({ ok: false, message: "Nieznany krok." }, { status: 400 });
}

import { NextResponse } from "next/server";
import { requireHostRole } from "@/lib/tokama/hostRole";

export const dynamic = "force-dynamic";

/** iOS app registers its APNs device token (admins and housekeepers). */
export async function POST(request: Request) {
  const auth = await requireHostRole(request, ["admin", "housekeeper"]);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const token = String(body?.token || "").trim().toLowerCase();
  if (!/^[0-9a-f]{64,200}$/.test(token)) return NextResponse.json({ ok: false, message: "Nieprawidłowy token urządzenia." }, { status: 400 });
  const environment = body?.environment === "sandbox" ? "sandbox" : "production";
  const { error } = await auth.db.from("hostapp_ios_devices").upsert({
    user_id: auth.user.id, token, environment, device_name: String(body?.device_name || "").slice(0, 80) || null,
    updated_at: new Date().toISOString(), disabled_at: null, last_error: null,
  }, { onConflict: "token" });
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** Sign-out: stop pushing to this phone. */
export async function DELETE(request: Request) {
  const auth = await requireHostRole(request, ["admin", "housekeeper"]);
  if (!auth.ok) return auth.response;
  const token = new URL(request.url).searchParams.get("token")?.trim().toLowerCase();
  if (token) await auth.db.from("hostapp_ios_devices").update({ disabled_at: new Date().toISOString() }).eq("token", token).eq("user_id", auth.user.id);
  return NextResponse.json({ ok: true });
}

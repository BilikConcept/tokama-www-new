import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isHostApiRequest, unauthorizedResponse } from "@/lib/tokama/hostAuth";

export const dynamic = "force-dynamic";

// Panel administrators = Supabase Auth users (every signed-in account has full access to the panel).

async function currentUserId(request: Request) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const { data } = await getSupabaseAdmin().auth.getUser(token);
  return data.user?.id || null;
}

/** Every panel account also needs an active HOSTapp profile (reservations, payments and settings check it). */
async function ensureProfiles(users: { id: string; email?: string | null }[], role: "admin" | "housekeeper" = "admin", displayName?: string) {
  if (!users.length) return;
  const rows = users.map((user) => ({ id: user.id, display_name: displayName || (user.email || "").split("@")[0] || "Administrator", language: "pl", role, is_active: true }));
  const { error } = await getSupabaseAdmin().from("hostapp_profiles").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw error;
}

async function listAdmins() {
  const { data, error } = await getSupabaseAdmin().auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error) throw error;
  await ensureProfiles(data.users);
  const { data: profiles } = await getSupabaseAdmin().from("hostapp_profiles").select("id, role");
  const roleById = new Map((profiles || []).map((p) => [p.id, p.role]));
  // iOS app 2026-11: housekeeping accounts are listed separately and never count as administrators.
  return data.users.map((user) => ({ id: user.id, email: user.email || "", createdAt: user.created_at, lastSignInAt: user.last_sign_in_at || null, role: roleById.get(user.id) === "housekeeper" ? "housekeeper" : "admin" }));
}

export async function GET(request: Request) {
  if (!(await isHostApiRequest(request))) return unauthorizedResponse();
  try {
    return NextResponse.json({ ok: true, admins: await listAdmins(), me: await currentUserId(request) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Nie udało się wczytać administratorów." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isHostApiRequest(request))) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  const email = String(body?.email || "").trim().toLowerCase();
  const password = String(body?.password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ ok: false, message: "Podaj poprawny adres e-mail." }, { status: 400 });
  if (password.length < 10) return NextResponse.json({ ok: false, message: "Hasło startowe musi mieć co najmniej 10 znaków." }, { status: 400 });
  const { data, error } = await getSupabaseAdmin().auth.admin.createUser({ email, password, email_confirm: true });
  if (error) {
    const exists = /already|registered|exists/i.test(error.message);
    return NextResponse.json({ ok: false, message: exists ? "To konto już ma dostęp do panelu." : error.message }, { status: exists ? 409 : 500 });
  }
  try {
    await ensureProfiles([data.user], body?.role === "housekeeper" ? "housekeeper" : "admin", String(body?.display_name || "").trim().slice(0, 60) || undefined);
  } catch (profileError) {
    await getSupabaseAdmin().auth.admin.deleteUser(data.user.id);
    return NextResponse.json({ ok: false, message: profileError instanceof Error ? profileError.message : "Nie udało się nadać dostępu." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, admin: { id: data.user.id, email: data.user.email } }, { status: 201 });
}

export async function DELETE(request: Request) {
  if (!(await isHostApiRequest(request))) return unauthorizedResponse();
  const id = new URL(request.url).searchParams.get("id")?.trim();
  if (!id) return NextResponse.json({ ok: false, message: "Brak identyfikatora." }, { status: 400 });
  try {
    if (id === (await currentUserId(request))) return NextResponse.json({ ok: false, message: "Nie możesz usunąć własnego konta." }, { status: 400 });
    const everyone = await listAdmins();
    const target = everyone.find((a) => a.id === id);
    if (target?.role !== "housekeeper" && everyone.filter((a) => a.role === "admin").length <= 1) return NextResponse.json({ ok: false, message: "W panelu musi zostać co najmniej jeden administrator." }, { status: 400 });
    const { error } = await getSupabaseAdmin().auth.admin.deleteUser(id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Nie udało się usunąć dostępu." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

/**
 * TOKAMA iOS app (2026-11): who is calling? Panel admins (owner/admin/editor, or a signed-in account without a
 * profile — the panel's historic behaviour) vs. housekeeping accounts, which only see the cleaning API.
 */
export type HostRole = "admin" | "housekeeper";

export async function resolveHostUser(request: Request) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const db = getSupabaseAdmin();
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: profile } = await db.from("hostapp_profiles").select("role, is_active, display_name").eq("id", data.user.id).maybeSingle();
  if (profile && profile.is_active === false) return null;
  const role: HostRole = profile?.role === "housekeeper" ? "housekeeper" : "admin";
  return { db, user: data.user, role, displayName: profile?.display_name || (data.user.email || "").split("@")[0] };
}

/** Allow the listed roles; returns either the caller or a ready 401/403 response. */
export async function requireHostRole(request: Request, roles: HostRole[]) {
  const caller = await resolveHostUser(request);
  if (!caller) return { ok: false as const, response: NextResponse.json({ ok: false, message: "Zaloguj się ponownie." }, { status: 401 }) };
  if (!roles.includes(caller.role)) return { ok: false as const, response: NextResponse.json({ ok: false, message: "To konto nie ma dostępu do tej części." }, { status: 403 }) };
  return { ok: true as const, ...caller };
}

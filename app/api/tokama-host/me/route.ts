import { NextResponse } from "next/server";
import { resolveHostUser } from "@/lib/tokama/hostRole";

export const dynamic = "force-dynamic";

/** iOS app: who am I (admin panel vs. housekeeping). */
export async function GET(request: Request) {
  const me = await resolveHostUser(request);
  if (!me) return NextResponse.json({ ok: false, message: "Zaloguj się ponownie." }, { status: 401 });
  return NextResponse.json({ ok: true, id: me.user.id, email: me.user.email, role: me.role, displayName: me.displayName }, { headers: { "Cache-Control": "no-store" } });
}

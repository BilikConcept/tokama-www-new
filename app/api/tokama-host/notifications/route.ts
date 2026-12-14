import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isHostApiRequest, unauthorizedResponse } from "@/lib/tokama/hostAuth";
import { buildHostFeed } from "@/lib/tokama/hostFeed";

export const dynamic = "force-dynamic";

/** Notification centre feed — see lib/tokama/hostFeed.ts. "Seen" is kept per device on the client. */
export async function GET(request: Request) {
  if (!(await isHostApiRequest(request))) return unauthorizedResponse();
  const items = await buildHostFeed(getSupabaseAdmin());
  return NextResponse.json({ ok: true, items }, { headers: { "Cache-Control": "no-store" } });
}

import { sendTokamaEmail } from "@/lib/tokamaNotifications";
import { buildSubscriptionEmail } from "@/lib/tokama/emails/guestJourney";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "invalid_origin" }, { status: 403 });
  }

  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return Response.json({ error: "invalid_input" }, { status: 413 });
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "invalid_input" }, { status: 400 });
  }

  if (!body || typeof body !== "object") return Response.json({ error: "invalid_input" }, { status: 400 });
  const { email, purpose, locale, consent, website } = body as Record<string, unknown>;
  const normalized = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (website) return Response.json({ ok: true });
  if (
    consent !== true || normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ||
    (purpose !== "newsletter" && purpose !== "christmas_launch") ||
    (locale !== "pl" && locale !== "en")
  ) {
    return Response.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const { data: inserted, error } = await getSupabaseAdmin()
      .from("tokama_subscriptions")
      .upsert({ email: normalized, purpose, locale, consent_version: "2026-11-09" }, {
        onConflict: "email,purpose",
        ignoreDuplicates: true,
      })
      .select("email");
    if (error) throw error;
    // Redesign 2026-11: confirmation e-mail, only for a new sign-up (duplicates are ignored above).
    if (inserted?.length) {
      try {
        await sendTokamaEmail({ to: normalized, ...buildSubscriptionEmail({ purpose: purpose as "newsletter" | "christmas_launch", locale: locale === "en" ? "en" : "pl" }) });
      } catch (emailError) {
        console.error("[tokama] subscription e-mail failed", emailError instanceof Error ? emailError.message : emailError);
      }
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}

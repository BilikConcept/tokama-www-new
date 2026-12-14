import { NextResponse } from "next/server";
import { requireHostApi } from "@/lib/tokama/hostApi";
import { encryptMailSecret } from "@/lib/tokama/mailCrypto";
import { MAIL_SETTINGS_COLUMNS } from "@/lib/tokama/mailSmtp";

export const runtime = "nodejs";

// Booking mailbox settings. The password is write-only: GET only reports whether one is stored.
export async function GET(request: Request) {
  const auth = await requireHostApi(request);
  if (!auth.ok) return auth.response;
  const { data, error } = await auth.supabase.from("tokama_booking_settings").select(MAIL_SETTINGS_COLUMNS).limit(1).maybeSingle();
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  return NextResponse.json({
    ok: true,
    settings: {
      enabled: Boolean(data?.mail_smtp_enabled),
      host: data?.mail_smtp_host || "",
      port: data?.mail_smtp_port || 465,
      secure: data?.mail_smtp_secure !== false,
      user: data?.mail_smtp_user || "booking@tokama.pl",
      fromName: data?.mail_from_name || "Rezerwacje | TOKAMA",
      passwordSet: Boolean(data?.mail_smtp_password_enc),
      verifiedAt: data?.mail_smtp_verified_at || null,
    },
  });
}

export async function POST(request: Request) {
  const auth = await requireHostApi(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const host = String(body?.host || "").trim();
  const user = String(body?.user || "").trim();
  const port = Number(body?.port);
  const password = typeof body?.password === "string" ? body.password : "";
  // The booking mailbox lives on MyDevil — only their mail servers are accepted (e.g. mail9.mydevil.net).
  if (!/^[a-z0-9-]+\.mydevil\.net$/i.test(host)) return NextResponse.json({ ok: false, message: "Podaj serwer poczty MyDevil, np. mail9.mydevil.net." }, { status: 400 });
  if (!/^[^\s@]+@tokama\.pl$/i.test(user)) return NextResponse.json({ ok: false, message: "Login musi być adresem skrzynki w domenie tokama.pl, np. booking@tokama.pl." }, { status: 400 });
  if (!Number.isInteger(port) || port < 1 || port > 65535) return NextResponse.json({ ok: false, message: "Nieprawidłowy port." }, { status: 400 });

  const { data: settings, error } = await auth.supabase.from("tokama_booking_settings").select("id,mail_smtp_password_enc").limit(1).maybeSingle();
  if (error || !settings) return NextResponse.json({ ok: false, message: error?.message || "Brak ustawień rezerwacji." }, { status: 500 });
  if (!password && !settings.mail_smtp_password_enc) return NextResponse.json({ ok: false, message: "Podaj hasło do skrzynki." }, { status: 400 });

  let passwordEnc: string | undefined;
  try {
    if (password) passwordEnc = encryptMailSecret(password);
  } catch (cryptoError) {
    return NextResponse.json({ ok: false, message: cryptoError instanceof Error ? cryptoError.message : "Nie udało się zaszyfrować hasła." }, { status: 500 });
  }

  const update: Record<string, unknown> = {
    mail_smtp_enabled: Boolean(body?.enabled),
    mail_smtp_host: host,
    mail_smtp_port: port,
    mail_smtp_secure: body?.secure !== false,
    mail_smtp_user: user,
    mail_from_name: String(body?.fromName || "").slice(0, 80) || null,
    updated_at: new Date().toISOString(),
  };
  if (passwordEnc) {
    update.mail_smtp_password_enc = passwordEnc;
    update.mail_smtp_verified_at = null;
  }
  const { error: updateError } = await auth.supabase.from("tokama_booking_settings").update(update).eq("id", settings.id);
  if (updateError) return NextResponse.json({ ok: false, message: updateError.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

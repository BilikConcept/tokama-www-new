import { NextResponse } from "next/server";
import { requireHostApi } from "@/lib/tokama/hostApi";
import { loadSmtpSettings, smtpFrom, smtpTransport } from "@/lib/tokama/mailSmtp";

export const runtime = "nodejs";

// Logs in to the saved mailbox and sends a short test message to the given address.
export async function POST(request: Request) {
  const auth = await requireHostApi(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const to = String(body?.to || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return NextResponse.json({ ok: false, message: "Podaj adres, na który wysłać test." }, { status: 400 });

  let settings;
  try {
    settings = await loadSmtpSettings(auth.supabase, { includeDisabled: true });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Nie udało się odczytać ustawień." }, { status: 500 });
  }
  if (!settings) return NextResponse.json({ ok: false, message: "Najpierw zapisz serwer, login i hasło skrzynki." }, { status: 400 });

  try {
    const transport = smtpTransport(settings);
    await transport.verify();
    await transport.sendMail({
      from: smtpFrom(settings),
      to,
      subject: "TOKAMA — test skrzynki rezerwacji",
      text: `To jest wiadomość testowa z panelu TOKAMA.\nSkrzynka ${settings.user} jest poprawnie połączona.`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ ok: false, message: `Logowanie lub wysyłka nie powiodła się: ${message}` }, { status: 502 });
  }

  const { data } = await auth.supabase.from("tokama_booking_settings").select("id").limit(1).maybeSingle();
  if (data) await auth.supabase.from("tokama_booking_settings").update({ mail_smtp_verified_at: new Date().toISOString() }).eq("id", data.id);
  return NextResponse.json({ ok: true, message: `Wysłano test na ${to}.` });
}
